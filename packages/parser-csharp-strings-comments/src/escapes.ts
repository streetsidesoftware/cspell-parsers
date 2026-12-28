import type { DecodedPart } from '@internal/utils';

/** The kinds of C# string that differ in which escapes they have. */
export type EscapeKind = 'regular' | 'verbatim' | 'interpolated' | 'verbatimInterpolated';

/**
 * One backslash escape, as defined by the C# specification.
 *
 * An `\x` escape takes as many hex digits as it can, up to 4.
 */
const BACKSLASH_ESCAPE = /\\(?:['"\\0abefnrtv]|x[\da-fA-F]{1,4}|u[\da-fA-F]{4}|U[\da-fA-F]{8})/;

/**
 * A backslash that doesn't start a valid escape.
 *
 * - With too few digits after `\u` or `\U`, it takes the digits too.
 * - Otherwise, it is the backslash alone, because what follows is most likely part of a word.
 */
const BROKEN_ESCAPE = /\\(?:u[\da-fA-F]{1,3}|U[\da-fA-F]{1,7})?/;
const DOUBLED_QUOTE = /""/;
const DOUBLED_BRACE = /\{\{|\}\}/;

const ESCAPE_PATTERNS: Readonly<Record<EscapeKind, RegExp>> = {
  regular: anyOf(BACKSLASH_ESCAPE, BROKEN_ESCAPE),
  verbatim: anyOf(DOUBLED_QUOTE),
  interpolated: anyOf(BACKSLASH_ESCAPE, BROKEN_ESCAPE, DOUBLED_BRACE),
  verbatimInterpolated: anyOf(DOUBLED_QUOTE, DOUBLED_BRACE),
};

const REPLACEMENT_CHARACTER = '\ufffd';

/** The number of hex digits an escape needs. */
const DIGIT_COUNTS: Readonly<Record<string, number>> = { x: 1, u: 4, U: 8 };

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
 * A broken escape, which C# rejects, becomes U+FFFD. See `BROKEN_ESCAPE` for how much of it.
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
  return SIMPLE_ESCAPES[escape[1]] ?? (isBroken(escape) ? REPLACEMENT_CHARACTER : decodeCodePoint(escape.slice(2)));
}

function isBroken(escape: string): boolean {
  const digitCount = DIGIT_COUNTS[escape[1]];
  return digitCount === undefined || escape.length - 2 < digitCount;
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
