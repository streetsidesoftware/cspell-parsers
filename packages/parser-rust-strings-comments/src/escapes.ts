import type { DecodedPart } from '@internal/utils';

/** The kinds of string that have escapes. Raw strings have none. */
export type StringKind = 'plain' | 'byte' | 'c';

/** An escaped line break, with the whitespace after it. */
const LINE_BREAK = String.raw`\\\r?\n[ \t\r\n]*`;

/** The escapes that every kind of string has. */
const COMMON = String.raw`\\[nrt0\\'"]|\\x[0-7][0-9a-fA-F]|${LINE_BREAK}`;
const UNICODE = String.raw`\\u\{(?:[0-9a-fA-F]_*){1,6}\}`;

/** The escape of a byte that isn't ASCII. */
const HIGH_BYTE = String.raw`\\x[89a-fA-F][0-9a-fA-F]`;

/** Neighboring high bytes. An escaped line break between them adds nothing to the string. */
const HIGH_BYTES = `(?<highBytes>${HIGH_BYTE}(?:(?:${LINE_BREAK})*${HIGH_BYTE})*)`;

/**
 * An escape that Rust rejects. It comes last in a pattern, so it only gets what the others leave.
 *
 * - With digits, it's the whole escape: `\x4`, `\u{1234567}`, `\u{41` without its brace, or `\u0041` without any.
 * - With an unknown letter or no digits, it's only the backslash, because the letters after it are most likely part of a word.
 *
 * Without its braces, `\u` only takes digits when the first one is 0 to 9, so `C:\ubuntu` keeps its word.
 */
const BROKEN = String.raw`(?<broken>\\x[0-9a-fA-F]{1,2}|\\u\{_*[0-9a-fA-F][0-9a-fA-F_]*\}?|\\u[0-9][0-9a-fA-F]{0,3}|\\)`;

/**
 * Matches one escape, or a run of high bytes.
 *
 * See https://doc.rust-lang.org/reference/tokens.html.
 */
const ESCAPES: Record<StringKind, RegExp> = {
  plain: new RegExp(`${COMMON}|${UNICODE}|${BROKEN}`, 'g'),
  byte: new RegExp(`${COMMON}|${HIGH_BYTES}|${BROKEN}`, 'g'),
  c: new RegExp(`${COMMON}|${HIGH_BYTES}|${UNICODE}|${BROKEN}`, 'g'),
};

const REPLACEMENT_CHARACTER = '\uFFFD';

const utf8Decoder = new TextDecoder('utf-8', { ignoreBOM: true });

/**
 * Splits a string's content into plain text and decoded escapes.
 *
 * The broken part of an escape becomes U+FFFD.
 */
export function* decodeEscapes(content: string, kind: StringKind): Generator<DecodedPart> {
  let end = 0;
  for (const match of content.matchAll(ESCAPES[kind])) {
    const [rawText] = match;
    const plainText = content.slice(end, match.index);
    yield { rawText: plainText, text: plainText };
    if (match.groups?.highBytes) {
      yield* decodeHighBytes(rawText);
    } else {
      yield { rawText, text: match.groups?.broken ? REPLACEMENT_CHARACTER : decodeEscape(rawText) };
    }
    end = match.index + rawText.length;
  }
  const plainText = content.slice(end);
  yield { rawText: plainText, text: plainText };
}

/**
 * Decodes a run of high bytes as UTF-8, with one part for each character.
 *
 * A byte that isn't part of a valid character becomes U+FFFD.
 */
function decodeHighBytes(run: string): DecodedPart[] {
  // Each piece is one byte, with any line breaks after it.
  const pieces = run.split(/(?=\\x)/);
  const bytes = Uint8Array.from(pieces, (piece) => parseInt(piece.slice(2, 4), 16));
  const parts: DecodedPart[] = [];
  let i = 0;
  while (i < bytes.length) {
    const end = i + sequenceLength(bytes[i]);
    const character = utf8Decoder.decode(bytes.subarray(i, end));
    const isValid = !character.includes(REPLACEMENT_CHARACTER);
    const next = isValid ? end : i + 1;
    parts.push({ rawText: pieces.slice(i, next).join(''), text: isValid ? character : REPLACEMENT_CHARACTER });
    i = next;
  }
  return parts;
}

/**
 * Gets the length of the UTF-8 sequence that a high byte starts.
 *
 * A byte that can't start one gets a length too. The decoder rejects it.
 */
function sequenceLength(firstByte: number): number {
  if (firstByte >= 0xf0) return 4;
  if (firstByte >= 0xe0) return 3;
  return 2;
}

/**
 * Decodes one well-formed escape that isn't a high byte.
 *
 * A `\u{...}` that isn't a character, such as a surrogate, becomes U+FFFD.
 */
function decodeEscape(escape: string): string {
  const c = escape[1];
  switch (c) {
    case 'n':
      return '\n';
    case 'r':
      return '\r';
    case 't':
      return '\t';
    case '0':
      return '\0';
    case '\r':
    case '\n':
      return '';
    case 'x':
      return String.fromCharCode(parseInt(escape.slice(2), 16));
    case 'u': {
      const codePoint = parseInt(escape.slice(3, -1).replaceAll('_', ''), 16);
      return isScalarValue(codePoint) ? String.fromCodePoint(codePoint) : REPLACEMENT_CHARACTER;
    }
    default:
      return c;
  }
}

/** Checks that Rust allows the code point, so it isn't a surrogate or past the end of Unicode. */
function isScalarValue(codePoint: number): boolean {
  return codePoint < 0xd800 || (codePoint > 0xdfff && codePoint <= 0x10ffff);
}
