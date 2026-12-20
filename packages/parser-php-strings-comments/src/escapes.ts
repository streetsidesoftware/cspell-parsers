/** A kind of string whose content has escapes. A nowdoc has none. */
export type EscapedStringKind = 'single' | 'double' | 'heredoc';

/**
 * One escape sequence.
 *
 * The last alternative takes any other character, or only the `\` at the end of the content.
 */
const ESCAPE_SEQUENCE = /\\(?:[0-7]{1,3}|[xX][0-9a-fA-F]{1,2}|u\{[0-9a-fA-F]+\}|[^]?)/uy;

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
  e: '\u001b',
  f: '\f',
  '\\': '\\',
  $: '$',
};

/** Stands for an escape that isn't a character on its own, such as one byte of a UTF-8 sequence. */
const NOT_A_CHARACTER = '\uFFFD';

/** Returns the source text of the escape that starts at the backslash at `start`. */
export function readEscape(content: string, start: number): string {
  ESCAPE_SEQUENCE.lastIndex = start;
  return ESCAPE_SEQUENCE.exec(content)?.[0] ?? '\\';
}

/**
 * Decodes the text of one escape.
 *
 * An unknown escape is returned as is, since PHP keeps its backslash.
 */
export function decodeEscape(rawText: string, kind: EscapedStringKind): string {
  if (rawText === '\\') return rawText;
  const c = rawText[1];
  if (kind === 'single') return c === '\\' || c === "'" ? c : rawText;
  // A quote needs no escape in a heredoc, so PHP keeps the backslash there.
  if (c === '"') return kind === 'double' ? c : rawText;
  if (c in SIMPLE_ESCAPES) return SIMPLE_ESCAPES[c];
  if (/[0-7]/.test(c)) return decodeByte(parseInt(rawText.slice(1), 8));
  if (/^\\x./i.test(rawText)) return decodeByte(parseInt(rawText.slice(2), 16));
  if (rawText.startsWith('\\u{')) return decodeCodePoint(rawText);
  return rawText;
}

/**
 * Decodes the value of an octal or hex escape.
 *
 * PHP drops the high bits of an octal escape above `\377`.
 */
function decodeByte(value: number): string {
  const byte = value & 0xff;
  return byte < 0x80 ? String.fromCharCode(byte) : NOT_A_CHARACTER;
}

/**
 * Decodes a `\u{...}` escape.
 *
 * A code point above U+10FFFF is an error in PHP, so that escape is returned as is.
 */
function decodeCodePoint(rawText: string): string {
  const codePoint = parseInt(rawText.slice(3, -1), 16);
  if (codePoint > 0x10ffff) return rawText;
  const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
  return isSurrogate ? NOT_A_CHARACTER : String.fromCodePoint(codePoint);
}
