import type { DecodedPart } from '@internal/utils';

/** The kinds of C# string that differ in which escapes they have. */
export type EscapeKind = 'regular' | 'verbatim' | 'interpolated' | 'verbatimInterpolated';

/**
 * One backslash escape, as defined by the C# specification.
 *
 * An `\x` escape takes as many hex digits as it can, up to 4.
 */
const BACKSLASH_ESCAPE = /\\(?:['"\\0abefnrtv]|x[\da-fA-F]{1,4}|u[\da-fA-F]{4}|U[\da-fA-F]{8})/;
const DOUBLED_QUOTE = /""/;
const DOUBLED_BRACE = /\{\{|\}\}/;

const ESCAPE_PATTERNS: Readonly<Record<EscapeKind, RegExp>> = {
  regular: anyOf(BACKSLASH_ESCAPE),
  verbatim: anyOf(DOUBLED_QUOTE),
  interpolated: anyOf(BACKSLASH_ESCAPE, DOUBLED_BRACE),
  verbatimInterpolated: anyOf(DOUBLED_QUOTE, DOUBLED_BRACE),
};

const REPLACEMENT_CHARACTER = '\ufffd';

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  "'": "'",
  '"': '"',
  '\\': '\\',
  '0': '\0',
  a: '\x07',
  b: '\b',
  e: '\x1b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
};

/**
 * Splits the content of a string into plain text and decoded escapes.
 *
 * A malformed escape, such as `\q` or `\u12`, is an error in C#. It stays as written.
 */
export function decodeEscapes(content: string, kind: EscapeKind): DecodedPart[] {
  // Splitting on a capture group puts the escapes at the odd indexes.
  return content
    .split(ESCAPE_PATTERNS[kind])
    .map((rawText, i) => ({ rawText, text: i % 2 === 1 ? decodeEscape(rawText) : rawText }));
}

function decodeEscape(escape: string): string {
  // A doubled quote or brace.
  if (escape[0] !== '\\') return escape[0];
  return SIMPLE_ESCAPES[escape[1]] ?? decodeCodePoint(escape.slice(2));
}

/**
 * Decodes the hex digits of an escape.
 *
 * A `\U` escape can go past the last code point, U+10FFFF.
 */
function decodeCodePoint(hex: string): string {
  const codePoint = parseInt(hex, 16);
  return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : REPLACEMENT_CHARACTER;
}

/** Matches any of `patterns`, in a capture group. */
function anyOf(...patterns: RegExp[]): RegExp {
  return new RegExp(`(${patterns.map((p) => p.source).join('|')})`);
}

// cspell:ignore abefnrtv
