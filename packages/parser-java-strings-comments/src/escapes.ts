import type { DecodedPart } from '@internal/utils';

/**
 * A Unicode escape.
 *
 * Java allows more than one `u`.
 */
const UNICODE_ESCAPE = String.raw`\\u+[0-9a-fA-F]{4}`;

/**
 * The Unicode escapes of one character.
 *
 * A character such as an emoji takes two, called a surrogate pair.
 */
const UNICODE_CHARACTER = String.raw`(?:\\u+[dD][89abAB][0-9a-fA-F]{2}\\u+[dD][c-fC-F][0-9a-fA-F]{2}|${UNICODE_ESCAPE})`;

/**
 * A backslash written as a Unicode escape.
 *
 * It can start an escape too: `\u005cn` is a newline.
 */
const UNICODE_BACKSLASH = String.raw`\\u+005[cC]`;

/**
 * What follows the backslash of an escape.
 *
 * The `[^]` takes any single character, which also covers malformed escapes such as `\q`.
 */
const ESCAPE_BODY = String.raw`(?:[0-3][0-7]{0,2}|[4-7][0-7]?|\r\n|[^])`;

/**
 * One escape sequence.
 *
 * What follows the backslash is optional, because the content can end with a backslash.
 */
const ESCAPE_SEQUENCE = new RegExp(
  `(${UNICODE_BACKSLASH}(?:${UNICODE_CHARACTER}|${ESCAPE_BODY})?|${UNICODE_CHARACTER}|\\\\${ESCAPE_BODY}?)`,
  'u',
);

const ESCAPE_SEQUENCE_AT = new RegExp(ESCAPE_SEQUENCE, 'uy');

const UNICODE_ESCAPES = new RegExp(UNICODE_ESCAPE, 'gu');

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  b: '\b',
  s: ' ',
  t: '\t',
  n: '\n',
  f: '\f',
  r: '\r',
  '"': '"',
  "'": "'",
  '\\': '\\',
};

/**
 * Finds the end of the escape that starts at `i`.
 *
 * The character at `i` must be a backslash, which always matches.
 */
export function findEscapeEnd(content: string, i: number): number {
  ESCAPE_SEQUENCE_AT.lastIndex = i;
  ESCAPE_SEQUENCE_AT.test(content);
  return ESCAPE_SEQUENCE_AT.lastIndex;
}

/** Splits the content of a literal into plain text and decoded escapes. */
export function decodeEscapes(content: string, isTextBlock: boolean): DecodedPart[] {
  // Splitting on a capture group puts the escapes at the odd indexes.
  return content
    .split(ESCAPE_SEQUENCE)
    .map((rawText, i) => ({ rawText, text: i % 2 ? decodeEscape(rawText, isTextBlock) : rawText }));
}

/**
 * Decodes one escape.
 *
 * The backslash of a malformed one is kept.
 */
function decodeEscape(rawText: string, isTextBlock: boolean): string {
  // Java translates Unicode escapes first, so `\u005c\u006e` becomes a backslash and an `n` here.
  // Half of a surrogate pair on its own isn't a character, so `toWellFormed` makes it U+FFFD.
  const escape = rawText
    .replace(UNICODE_ESCAPES, (unicode) => String.fromCharCode(parseInt(unicode.slice(-4), 16)))
    .toWellFormed();
  if (!escape.startsWith('\\')) return escape;

  const body = escape.slice(1);
  if (/^[0-7]/u.test(body)) return String.fromCharCode(parseInt(body, 8));
  if (isTextBlock && /^[\r\n]/u.test(body)) return '';
  return SIMPLE_ESCAPES[body] ?? escape;
}
