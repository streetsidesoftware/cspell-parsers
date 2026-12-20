import type { DecodedPart } from '@internal/utils';

/** Stands in for a byte of 0x80 and above, such as `\xc3`, which isn't a character on its own. */
const BYTE_PLACEHOLDER = '\ufffd';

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
  return decodeParts(content, SINGLE_QUOTED_ESCAPE, (escape) => escape[1]);
}

/** Decodes a piece of a `"..."` string, a backtick command, or an interpolated heredoc. */
export function decodeInterpolated(content: string): DecodedPart[] {
  return decodeParts(content, INTERPOLATED_ESCAPE, decodeEscape);
}

function decodeParts(content: string, escapePattern: RegExp, decode: (escape: string) => string): DecodedPart[] {
  // Splitting on a capture group puts the escapes at the odd indexes.
  return content.split(escapePattern).map((rawText, i) => ({ rawText, text: i % 2 === 1 ? decode(rawText) : rawText }));
}

function decodeEscape(escape: string): string {
  if (/^\\(?:c|[CM]-)[^]/.test(escape)) return decodeModified(escape);

  const body = escape.slice(1);
  if (body === '\n' || body === '\r\n') return '';
  if (/^[0-7]/.test(body)) return decodeByte(parseInt(body, 8));
  if (/^x./.test(body)) return decodeByte(parseInt(body.slice(1), 16));
  if (/^u./.test(body)) return decodeCodePoints(body) ?? body;
  return NAMED_ESCAPES[body] ?? body;
}

/** Decodes a control or meta form, whose target can be an escape itself. */
function decodeModified(escape: string): string {
  if (escape[1] === 'M') return BYTE_PLACEHOLDER; // Meta sets the high bit.
  const target = escape.slice(escape[1] === 'c' ? 2 : 3);
  const char = target.startsWith('\\') ? decodeEscape(target) : target;
  return char === '?' ? '\x7f' : decodeByte((char.codePointAt(0) ?? 0) & 0x9f);
}

/**
 * Decodes a byte.
 *
 * Ruby drops the bits above the eighth, as in `\400`.
 */
function decodeByte(value: number): string {
  const byte = value & 0xff;
  return byte < 0x80 ? String.fromCharCode(byte) : BYTE_PLACEHOLDER;
}

/**
 * Decodes the part after the backslash of `\u00e9` or `\u{48 69}`.
 *
 * Returns `undefined` if one of the code points isn't a character.
 */
function decodeCodePoints(body: string): string | undefined {
  const codePoints = (body.match(/[\da-fA-F]+/g) ?? []).map((hex) => parseInt(hex, 16));
  const isValid = codePoints.every((c) => c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff));
  return isValid ? codePoints.map((c) => String.fromCodePoint(c)).join('') : undefined;
}
