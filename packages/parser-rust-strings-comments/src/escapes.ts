import type { DecodedPart } from '@internal/utils';

/** The kinds of string that have escapes. Raw strings have none. */
export type StringKind = 'plain' | 'byte' | 'c';

/** The escapes that every kind of string has. An escaped line break includes the whitespace after it. */
const COMMON = String.raw`[nrt0\\'"]|\r?\n[ \t\r\n]*`;
const ASCII = 'x[0-7][0-9a-fA-F]';
const BYTE = 'x[0-9a-fA-F]{2}';
const UNICODE = String.raw`u\{(?:[0-9a-fA-F]_*){1,6}\}`;

/** Matches one well-formed escape. See https://doc.rust-lang.org/reference/tokens.html. */
const ESCAPES: Record<StringKind, RegExp> = {
  plain: new RegExp(String.raw`(\\(?:${COMMON}|${ASCII}|${UNICODE}))`),
  byte: new RegExp(String.raw`(\\(?:${COMMON}|${BYTE}))`),
  c: new RegExp(String.raw`(\\(?:${COMMON}|${BYTE}|${UNICODE}))`),
};

const REPLACEMENT_CHARACTER = '\uFFFD';

/**
 * Splits a string's content into plain text and decoded escapes.
 *
 * A malformed escape stays as it's written.
 */
export function decodeEscapes(content: string, kind: StringKind): DecodedPart[] {
  // Splitting on a capture group puts the escapes at the odd indexes.
  return content
    .split(ESCAPES[kind])
    .map((rawText, i) => ({ rawText, text: i % 2 === 1 ? decodeEscape(rawText) : rawText }));
}

/**
 * Decodes one well-formed escape.
 *
 * A `\u{...}` that isn't a character, such as a surrogate, stays as it's written.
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
    case 'x': {
      const byte = parseInt(escape.slice(2), 16);
      // A byte from 0x80 is only part of a character.
      return byte < 0x80 ? String.fromCharCode(byte) : REPLACEMENT_CHARACTER;
    }
    case 'u': {
      const codePoint = parseInt(escape.slice(3, -1).replaceAll('_', ''), 16);
      return isScalarValue(codePoint) ? String.fromCodePoint(codePoint) : escape;
    }
    default:
      return c;
  }
}

/** Checks that Rust allows the code point, so it isn't a surrogate or past the end of Unicode. */
function isScalarValue(codePoint: number): boolean {
  return codePoint < 0xd800 || (codePoint > 0xdfff && codePoint <= 0x10ffff);
}
