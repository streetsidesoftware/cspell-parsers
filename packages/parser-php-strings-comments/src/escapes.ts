import type { DecodedPart } from '@internal/utils';

/** A kind of string whose content has escapes. A nowdoc has none. */
export type EscapedStringKind = 'single' | 'double' | 'heredoc';

/**
 * One escape sequence.
 *
 * The last alternative takes any other character, or only the `\` at the end of the content.
 */
const ESCAPE_SEQUENCE = /\\(?:[0-7]{1,3}|[xX][0-9a-fA-F]{1,2}|u\{[0-9a-fA-F]+\}?|[^]?)/uy;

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

/** Stands for an escape that doesn't form a character, such as a stray byte or a surrogate. */
const NOT_A_CHARACTER = '\uFFFD';

/** Keeps a byte order mark, which the decoder would otherwise drop. */
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Decodes the escape that starts at the backslash at `start`.
 *
 * - Byte escapes that form one UTF-8 character together, such as `\xc3\xa9`, are decoded as one part.
 * - Only the backslash of a `\u{` without digits is replaced, since the text after it is most likely a word.
 */
export function decodeEscapeAt(content: string, start: number, kind: EscapedStringKind): DecodedPart {
  const rawText = readEscape(content, start);
  if (kind === 'single') return { rawText, text: decodeSingleQuotedEscape(rawText) };
  if (isCodePointWithoutDigits(content, start, rawText)) {
    return { rawText: '\\', text: NOT_A_CHARACTER };
  }
  const byte = readByte(rawText);
  if (byte === undefined) return { rawText, text: decodeEscape(rawText, kind) };
  if (byte < 0x80) return { rawText, text: String.fromCharCode(byte) };
  return decodeByteSequence(content, start, sequenceLength(byte)) ?? { rawText, text: NOT_A_CHARACTER };
}

/** Returns the source text of the escape at `start`, or an empty string when there is none. */
function readEscape(content: string, start: number): string {
  ESCAPE_SEQUENCE.lastIndex = start;
  return ESCAPE_SEQUENCE.exec(content)?.[0] ?? '';
}

/** Decodes `\\` and `\'`, the only escapes of a single-quoted string. Any other text is returned as is. */
function decodeSingleQuotedEscape(rawText: string): string {
  return rawText === '\\\\' || rawText === "\\'" ? rawText[1] : rawText;
}

/**
 * Checks for a `\u{` without digits, which PHP rejects.
 *
 * In `\u{$name}`, the `\u` is plain text and the rest is a hole.
 */
function isCodePointWithoutDigits(content: string, start: number, rawText: string): boolean {
  return rawText === '\\u' && content[start + 2] === '{' && content[start + 3] !== '$';
}

/**
 * Returns the byte that an octal or hex escape writes, or undefined for any other text.
 *
 * PHP drops the high bits of an octal escape above `\377`.
 */
function readByte(rawText: string): number | undefined {
  if (/^\\[0-7]/.test(rawText)) return parseInt(rawText.slice(1), 8) & 0xff;
  if (/^\\x./i.test(rawText)) return parseInt(rawText.slice(2), 16);
  return undefined;
}

/** Returns how many bytes the UTF-8 character has that starts with `firstByte`. */
function sequenceLength(firstByte: number): number {
  if (firstByte >= 0xf0) return 4;
  return firstByte >= 0xe0 ? 3 : 2;
}

/** Decodes `length` neighboring byte escapes to one character, or returns undefined when they don't form one. */
function decodeByteSequence(content: string, start: number, length: number): DecodedPart | undefined {
  const bytes: number[] = [];
  let end = start;
  while (bytes.length < length) {
    const rawText = readEscape(content, end);
    const byte = readByte(rawText);
    if (byte === undefined) return undefined;
    bytes.push(byte);
    end += rawText.length;
  }
  try {
    return { rawText: content.slice(start, end), text: utf8.decode(Uint8Array.from(bytes)) };
  } catch {
    return undefined;
  }
}

/**
 * Decodes one escape of a double-quoted string or heredoc that doesn't write a byte.
 *
 * An unknown escape is returned as is, since PHP keeps its backslash.
 */
function decodeEscape(rawText: string, kind: 'double' | 'heredoc'): string {
  if (rawText === '\\') return rawText;
  const c = rawText[1];
  // A quote needs no escape in a heredoc, so PHP keeps the backslash there.
  if (c === '"') return kind === 'double' ? c : rawText;
  if (c in SIMPLE_ESCAPES) return SIMPLE_ESCAPES[c];
  if (rawText.startsWith('\\u{')) return decodeCodePoint(rawText);
  return rawText;
}

/**
 * Decodes a `\u{...}` escape.
 *
 * It isn't a character when the closing brace is missing, or when its value is a surrogate or too large.
 */
function decodeCodePoint(rawText: string): string {
  const codePoint = parseInt(rawText.slice(3), 16);
  const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
  const isCharacter = rawText.endsWith('}') && codePoint <= 0x10ffff && !isSurrogate;
  return isCharacter ? String.fromCodePoint(codePoint) : NOT_A_CHARACTER;
}
