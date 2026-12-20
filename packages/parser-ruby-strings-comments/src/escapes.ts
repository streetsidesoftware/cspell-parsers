import type { DecodedPart } from '@internal/utils';

/** Stands in for a byte or a code point that doesn't give a valid character. */
const INVALID_CHARACTER = '\ufffd';

const utf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** A byte of 0x80 and above, such as `\xc3`. It takes several of them to form a character. */
type Byte = number;

/** One piece of a string's content, before its bytes are combined into characters. */
interface Piece {
  readonly rawText: string;
  readonly value: string | Byte;
}

/** The only two escapes in a `'...'` string. */
const SINGLE_QUOTED_ESCAPE = /(\\[\\'])/;

/** The escapes that stand for a character other than the one after the backslash. */
const NAMED_ESCAPES: Readonly<Record<string, string>> = {
  a: '\x07',
  b: '\b',
  t: '\t',
  n: '\n',
  v: '\v',
  f: '\f',
  r: '\r',
  e: '\x1b',
  s: ' ',
};

/**
 * One escape that isn't a control or meta form.
 *
 * The last alternative also covers malformed escapes, such as `\xZ`.
 */
const BASIC_ESCAPE = /\\(?:[0-7]{1,3}|x[\da-fA-F]{1,2}|u[\da-fA-F]{4}|u\{[\da-fA-F \t]*\}|\r\n|[^])/u;

/** The start of a control or meta form: `\c`, `\C-`, or `\M-`. */
const MODIFIER = /\\(?:c|C-|M-)/u;

/**
 * One escape in an interpolated string.
 *
 * A control and a meta form can be combined, as in `\M-\C-x`.
 */
const INTERPOLATED_ESCAPE = new RegExp(
  `((?:${MODIFIER.source}){1,2}(?:${BASIC_ESCAPE.source}|[^\\\\])|${BASIC_ESCAPE.source})`,
  'u',
);

/** Decodes the content of a `'...'` string. */
export function decodeSingleQuoted(content: string): DecodedPart[] {
  return combineBytes(splitPieces(content, SINGLE_QUOTED_ESCAPE, (escape) => escape[1]));
}

/** Decodes a piece of a `"..."` string, a backtick command, or an interpolated heredoc. */
export function decodeInterpolated(content: string): DecodedPart[] {
  return combineBytes(splitPieces(content, INTERPOLATED_ESCAPE, decodeEscape));
}

/** Splits `content` into plain text and decoded escapes. */
function splitPieces(content: string, escapePattern: RegExp, decode: (escape: string) => string | Byte): Piece[] {
  // Splitting on a capture group puts the escapes at the odd indexes.
  return content
    .split(escapePattern)
    .map((rawText, i) => ({ rawText, value: i % 2 === 1 ? decode(rawText) : rawText }));
}

/** Combines neighboring bytes into the UTF-8 characters they form. */
function combineBytes(pieces: readonly Piece[]): DecodedPart[] {
  const parts: DecodedPart[] = [];
  let i = 0;
  while (i < pieces.length) {
    const { rawText, value } = pieces[i];
    if (typeof value === 'string') {
      parts.push({ rawText, text: value });
      i++;
      continue;
    }
    const end = findCharacterEnd(pieces, i, value);
    const character = pieces.slice(i, end);
    const text = decodeUtf8(character.map((piece) => piece.value).filter((v) => typeof v === 'number'));
    if (text === undefined) {
      parts.push({ rawText, text: INVALID_CHARACTER });
      i++;
      continue;
    }
    parts.push({ rawText: character.map((piece) => piece.rawText).join(''), text });
    i = end;
  }
  return parts;
}

/**
 * Finds the end of the UTF-8 character that starts with `firstByte`, at `pieces[start]`.
 *
 * Pieces that decode to nothing, such as a joined line break, don't end the character.
 */
function findCharacterEnd(pieces: readonly Piece[], start: number, firstByte: Byte): number {
  let missing = utf8Length(firstByte) - 1;
  let end = start + 1;
  while (missing > 0 && end < pieces.length) {
    const { value } = pieces[end];
    if (typeof value === 'number') missing--;
    else if (value) break;
    end++;
  }
  return end;
}

/** The number of bytes in a UTF-8 character that starts with `firstByte`. */
function utf8Length(firstByte: Byte): number {
  if (firstByte >= 0xf0) return 4;
  if (firstByte >= 0xe0) return 3;
  return 2;
}

/** Returns `undefined` if the bytes aren't valid UTF-8. */
function decodeUtf8(bytes: readonly Byte[]): string | undefined {
  try {
    return utf8Decoder.decode(Uint8Array.from(bytes));
  } catch {
    return undefined;
  }
}

function decodeEscape(escape: string): string | Byte {
  if (/^\\(?:c|[CM]-)[^]/.test(escape)) return decodeModified(escape);

  const body = escape.slice(1);
  if (body === '\n' || body === '\r\n') return '';
  if (/^[0-7]/.test(body)) return toCharacterOrByte(parseInt(body, 8));
  if (/^x./.test(body)) return toCharacterOrByte(parseInt(body.slice(1), 16));
  if (/^u./.test(body)) return decodeCodePoints(body);
  return NAMED_ESCAPES[body] ?? body;
}

/** Decodes a control or meta form, whose target can be an escape itself. */
function decodeModified(escape: string): string | Byte {
  const target = escape.slice(escape[1] === 'c' ? 2 : 3);
  const value = target.startsWith('\\') ? decodeEscape(target) : target;
  const code = typeof value === 'number' ? value : (value.codePointAt(0) ?? 0);
  if (escape[1] === 'M') return toCharacterOrByte(code | 0x80);
  return value === '?' ? '\x7f' : toCharacterOrByte(code & 0x9f);
}

/**
 * Returns the character for a value below 0x80, and the byte for any other.
 *
 * Ruby drops the bits above the eighth, as in `\400`.
 */
function toCharacterOrByte(value: number): string | Byte {
  const byte = value & 0xff;
  return byte < 0x80 ? String.fromCharCode(byte) : byte;
}

/**
 * Decodes the part after the backslash of `\u00e9` or `\u{48 69}`.
 *
 * A code point that isn't a character, such as half of a surrogate pair, becomes U+FFFD.
 */
function decodeCodePoints(body: string): string {
  const codePoints = (body.match(/[\da-fA-F]+/g) ?? []).map((hex) => parseInt(hex, 16));
  return codePoints.map((c) => (isCharacter(c) ? String.fromCodePoint(c) : INVALID_CHARACTER)).join('');
}

function isCharacter(codePoint: number): boolean {
  return codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff);
}
