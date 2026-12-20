// cspell:ignore abfnrtv
import type { DecodedPart } from '@internal/utils';
import { lookupUnicodeName } from '@internal/utils';

/** What a string's prefix says about its text. */
export interface StringKind {
  /** It has no backslash escapes. */
  readonly isRaw: boolean;
  /** Its escapes stand for bytes, not characters. */
  readonly isBytes: boolean;
  /** It's an f-string, so a doubled brace is an escape. */
  readonly isF: boolean;
}

const LINE_BREAK = String.raw`\\(?:\r\n|\r|\n)`;

/** The escapes that both text and bytes have. */
const COMMON = String.raw`\\[\\'"abfnrtv]|\\[0-7]{1,3}|\\x[0-9a-fA-F]{2}|${LINE_BREAK}`;

/** An escape that gives a character by its Unicode name. */
const NAMED = String.raw`\\N\{[A-Za-z0-9 -]+\}`;

const UNICODE = String.raw`\\u[0-9a-fA-F]{4}|\\U[0-9a-fA-F]{8}|${NAMED}`;

/**
 * The escape of a byte that isn't ASCII.
 *
 * See `octalByte` for the octal ones.
 */
const HIGH_BYTE = String.raw`(?:\\x[89a-fA-F][0-9a-fA-F]|\\[2367][0-7]{2})`;

/**
 * Neighboring high bytes.
 *
 * An escaped line break between them adds nothing to the string.
 */
const HIGH_BYTES = `${HIGH_BYTE}(?:(?:${LINE_BREAK})*${HIGH_BYTE})*`;

/**
 * An escape that Python rejects.
 *
 * - With too few digits, it's the whole escape.
 * - With no digits or no name, it's only the backslash. The letters after it are most likely part of a word.
 */
const BROKEN_BYTE = String.raw`\\x[0-9a-fA-F]|\\(?=x)`;
const BROKEN_TEXT = String.raw`${BROKEN_BYTE}|\\u[0-9a-fA-F]{1,3}|\\U[0-9a-fA-F]{1,7}|\\(?=[uUN])`;

const DOUBLED_BRACE = String.raw`\{\{|\}\}`;

/**
 * Each matches one escape, or a run of high bytes.
 *
 * The broken escapes come last, so they only match what no other escape does.
 *
 * See https://docs.python.org/3/reference/lexical_analysis.html#escape-sequences.
 */
const TEXT_ESCAPES = new RegExp(`(${COMMON}|${UNICODE}|${BROKEN_TEXT})`);
const BYTES_ESCAPES = new RegExp(`(${HIGH_BYTES}|${COMMON}|${BROKEN_BYTE})`);
const F_STRING_ESCAPES = new RegExp(`(${COMMON}|${UNICODE}|${BROKEN_TEXT}|${DOUBLED_BRACE})`);
const RAW_F_STRING_ESCAPES = new RegExp(`(${DOUBLED_BRACE})`);

const STARTS_WITH_HIGH_BYTE = new RegExp(`^${HIGH_BYTE}`);
const NAMED_ESCAPE_AT = new RegExp(NAMED, 'y');

const REPLACEMENT_CHARACTER = '\uFFFD';

const utf8Decoder = new TextDecoder('utf-8', { ignoreBOM: true });

/**
 * Splits the text of a string into plain text and decoded escapes.
 *
 * - An escape that Python doesn't know, such as `\q`, stays as it's written.
 * - A broken escape, such as `\x4`, becomes U+FFFD.
 * - A `\N{...}` escape stays as it's written when `lookupUnicodeName` doesn't know the name.
 */
export function decodeEscapes(content: string, kind: StringKind): DecodedPart[] {
  const escapes = escapesOf(kind);
  if (!escapes) return [{ rawText: content, text: content }];
  // Splitting on a capture group puts the escapes at the odd indexes.
  return content.split(escapes).flatMap((rawText, i) => {
    if (i % 2 === 0) return { rawText, text: rawText };
    if (kind.isBytes && STARTS_WITH_HIGH_BYTE.test(rawText)) return decodeHighBytes(rawText);
    return { rawText, text: decodeEscape(rawText, kind) };
  });
}

/** Returns the length of the `\N{...}` escape at `content[i]`, or 0 when there is none. */
export function namedEscapeLength(content: string, i: number): number {
  NAMED_ESCAPE_AT.lastIndex = i;
  return NAMED_ESCAPE_AT.exec(content)?.[0].length ?? 0;
}

function escapesOf(kind: StringKind): RegExp | undefined {
  if (kind.isRaw) return kind.isF ? RAW_F_STRING_ESCAPES : undefined;
  if (kind.isF) return F_STRING_ESCAPES;
  return kind.isBytes ? BYTES_ESCAPES : TEXT_ESCAPES;
}

/**
 * Decodes a run of high bytes as UTF-8, with one part for each character.
 *
 * A byte that isn't part of a valid character becomes U+FFFD.
 */
function decodeHighBytes(run: string): DecodedPart[] {
  // Each piece is one byte, with any line breaks after it.
  const pieces = run.split(/(?=\\[x0-7])/);
  const bytes = Uint8Array.from(pieces, byteValue);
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

/** Reads the byte of a three-digit octal or a hex escape. */
function byteValue(escape: string): number {
  return escape[1] === 'x' ? parseInt(escape.slice(2, 4), 16) : octalByte(escape.slice(1, 4));
}

/**
 * Reads the octal digits of a byte.
 *
 * Python keeps only the low 8 bits.
 */
function octalByte(digits: string): number {
  return parseInt(digits, 8) & 0xff;
}

/**
 * Returns the length of the UTF-8 sequence that a high byte starts.
 *
 * A byte that can't start one gets a length too. The decoder rejects it.
 */
function sequenceLength(firstByte: number): number {
  if (firstByte >= 0xf0) return 4;
  if (firstByte >= 0xe0) return 3;
  return 2;
}

/** Decodes one escape that isn't a high byte. */
function decodeEscape(escape: string, kind: StringKind): string {
  const c = escape[1];
  switch (c) {
    case 'a':
      return '\x07';
    case 'b':
      return '\b';
    case 'f':
      return '\f';
    case 'n':
      return '\n';
    case 'r':
      return '\r';
    case 't':
      return '\t';
    case 'v':
      return '\v';
    case '\r':
    case '\n':
      return '';
    case 'N':
      // Python accepts a name in any case.
      return lookupUnicodeName(escape.slice(3, -1).toUpperCase()) ?? escape;
    case 'x':
      return decodeCodePoint(escape.slice(2), 2);
    case 'u':
      return decodeCodePoint(escape.slice(2), 4);
    case 'U':
      return decodeCodePoint(escape.slice(2), 8);
    case undefined:
      return REPLACEMENT_CHARACTER; // The backslash of a broken escape.
  }
  if (/[0-7]/.test(c)) {
    const digits = escape.slice(1);
    return String.fromCharCode(kind.isBytes ? octalByte(digits) : parseInt(digits, 8));
  }
  return c; // A quote, a backslash, or a doubled brace.
}

/**
 * Decodes the hex digits of a code point.
 *
 * Too few digits, or a value that isn't a character, become U+FFFD.
 */
function decodeCodePoint(digits: string, expectedLength: number): string {
  const codePoint = parseInt(digits, 16);
  const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
  const isCharacter = digits.length === expectedLength && codePoint <= 0x10ffff && !isSurrogate;
  return isCharacter ? String.fromCodePoint(codePoint) : REPLACEMENT_CHARACTER;
}
