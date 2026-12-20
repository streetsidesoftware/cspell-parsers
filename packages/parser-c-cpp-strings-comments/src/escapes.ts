import type { DecodedPart } from '@internal/utils';

/** The patterns of what can follow the backslash, in the order to try them. */
const ESCAPE_PATTERNS = [
  /[0-7]{1,3}/,
  /o\{[0-7]+\}/,
  /x[0-9a-fA-F]+/,
  /x\{[0-9a-fA-F]+\}/,
  /u[0-9a-fA-F]{4}/,
  /u\{[0-9a-fA-F]+\}/,
  /U[0-9a-fA-F]{8}/,
  /N\{[A-Z0-9 -]+\}/,
  // A line splice. C++23 allows spaces before the line break, as GCC and Clang do.
  /[ \t\v\f]*\r?\n/,
  // Any other character, which also covers malformed escapes such as `\xZ`.
  /[^]/,
];

/**
 * One escape sequence.
 *
 * The final `?` allows a backslash at the end of the content.
 */
const ESCAPE_SEQUENCE = new RegExp(`(\\\\(?:${ESCAPE_PATTERNS.map((pattern) => pattern.source).join('|')})?)`);

/**
 * The letters that stand for another character.
 *
 * Both `\e` and `\E` are GCC and Clang extensions.
 */
const CONTROL_ESCAPES: ReadonlyMap<string, string> = new Map([
  ['a', '\x07'],
  ['b', '\b'],
  ['e', '\x1b'],
  ['E', '\x1b'],
  ['f', '\f'],
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
  ['v', '\v'],
]);

/**
 * Stands in for an escape that isn't turned into its character.
 *
 * It isn't a letter, so it ends a word.
 */
const REPLACEMENT_CHARACTER = '\ufffd';

/** Splits the content of a string or char literal into plain text and decoded escapes. */
export function* decodeEscapes(content: string): Generator<DecodedPart> {
  // Splitting on a capture group puts the escapes at the odd indexes.
  for (const [i, rawText] of content.split(ESCAPE_SEQUENCE).entries()) {
    yield { rawText, text: i % 2 === 1 ? decodeEscape(rawText) : rawText };
  }
}

/**
 * Decodes one match of `ESCAPE_SEQUENCE`.
 *
 * An unknown or malformed escape only loses its backslash.
 */
function decodeEscape(rawText: string): string {
  const body = rawText.slice(1);
  if (body.endsWith('\n')) return '';
  if (/^[0-7]/.test(body)) return decodeCodeUnit(parseInt(body, 8));
  if (body.length < 2) return CONTROL_ESCAPES.get(body) ?? body;

  const digits = body.slice(1).replace(/[{}]/g, '');
  switch (body[0]) {
    case 'o':
      return decodeCodeUnit(parseInt(digits, 8));
    case 'x':
      return decodeCodeUnit(parseInt(digits, 16));
    case 'N':
      // Finding the character would take the Unicode name table.
      return REPLACEMENT_CHARACTER;
    default:
      return decodeCodePoint(parseInt(digits, 16));
  }
}

/**
 * Decodes an octal or hex escape.
 *
 * From 0x80, the meaning depends on the encoding of the string. It's often one byte of a UTF-8 character.
 */
function decodeCodeUnit(value: number): string {
  return value < 0x80 ? String.fromCharCode(value) : REPLACEMENT_CHARACTER;
}

function decodeCodePoint(value: number): string {
  const isCharacter = value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff);
  return isCharacter ? String.fromCodePoint(value) : REPLACEMENT_CHARACTER;
}
