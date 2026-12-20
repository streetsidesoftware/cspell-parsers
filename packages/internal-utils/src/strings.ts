import type { SourceMap } from '@cspell/cspell-types';

/** One piece of a string/template literal's content, in source order (no surrounding quotes/backticks). */
export interface StringPart {
  /** The exact source text of this piece - a `string_fragment`'s literal text, or one `escape_sequence`. */
  readonly text: string;
  /** True if `text` is a single escape sequence (e.g. `\n`, `\u00e9`, `\x41`) that should be decoded. */
  readonly isEscape: boolean;
}

export interface DecodedText {
  /** The decoded text, ready to spell check. */
  readonly text: string;
  /** Maps an offset in `text` back to an offset in the source text of the parts. See {@link SourceMap}. */
  readonly map: SourceMap;
}

/**
 * Decodes the parts of a JavaScript string into the text to spell check, with a map back to the source.
 *
 * Escapes are decoded by JavaScript's rules:
 *
 * - `\n`, `\x41`, `\u00e9` and octal escapes such as `\101` become their character.
 * - A line continuation is left out.
 * - Half of a surrogate pair without its other half becomes U+FFFD, the replacement character.
 * - The broken part of a broken escape, such as `\x4`, becomes U+FFFD.
 *
 * The caller splits the string into parts.
 * It leaves out the quotes, and the delimiters of a template substitution (`${` and `}`).
 */
export function decodeStringParts(parts: readonly StringPart[]): DecodedText {
  const map: SourceMap = [];
  let text = '';
  for (const part of parts) {
    const decoded = part.isEscape ? decodeEscapeSequence(part.text) : part.text;
    map.push(part.text.length, decoded.length);
    text += decoded;
  }
  // Only the joined text shows which surrogates are unpaired.
  // The replacement has the same length, which keeps the map valid.
  return { text: text.toWellFormed(), map };
}

/** One piece of a string literal, already decoded by the parser for its language. */
export interface DecodedPart {
  /** The exact source text, such as `\n` or `\u00e9`. */
  readonly rawText: string;
  /**
   * The text to spell check in place of `rawText`.
   *
   * It is empty for a part to leave out, such as a quote.
   */
  readonly text: string;
}

/**
 * Joins decoded parts into one text, with a map back to the source.
 *
 * The parts must be in source order.
 *
 * Use it when a language's escapes differ from JavaScript's, which `decodeStringParts` follows.
 */
export function joinDecodedParts(parts: Iterable<DecodedPart>): DecodedText {
  const map: SourceMap = [];
  let text = '';
  for (const part of parts) {
    // Skip an empty part: its `0, 0` pair would be read as the marker below.
    if (!part.rawText && !part.text) continue;
    const isSameLength = part.rawText.length === part.text.length;
    // Equal lengths would read as unchanged text.
    // A `0, 0` pair marks the next segment as one that can't be split.
    if (isSameLength && part.rawText !== part.text) {
      map.push(0, 0);
    }
    map.push(part.rawText.length, part.text.length);
    text += part.text;
  }
  return { text, map };
}

/**
 * Matches the digits of an octal escape.
 *
 * The highest value is 377.
 * In `\400`, the escape is `\40` and the last `0` is plain text.
 */
const OCTAL_DIGITS = /^[0-3]?[0-7]{1,2}/;

/** Decodes one escape sequence's raw text (always starting with `\`) to the character(s) it represents. */
function decodeEscapeSequence(raw: string): string {
  const c = raw[1];
  switch (c) {
    case 'n':
      return '\n';
    case 't':
      return '\t';
    case 'r':
      return '\r';
    case 'b':
      return '\b';
    case 'f':
      return '\f';
    case 'v':
      return '\v';
    case '0':
    case '1':
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
    case '7':
      return raw.slice(1).replace(OCTAL_DIGITS, (digits) => String.fromCharCode(parseInt(digits, 8)));
    case '\\':
    case "'":
    case '"':
    case '`':
    case '$':
      return c;
    case '\n':
    case '\r':
    case '\u2028':
    case '\u2029':
      return ''; // line continuation - splices the escaped line break out of the string entirely
    case 'x':
    case 'u':
      return decodeHexEscape(raw);
    default:
      // Everything else, such as an unrecognized letter: the JS/TS spec just drops the backslash and keeps
      // the character(s) after it as-is.
      return raw.slice(1);
  }
}

const REPLACEMENT_CHARACTER = '\ufffd';

/** A complete hex escape: `\x41`, `\u00e9` or `\u{1F600}`. */
const HEX_ESCAPE = /^\\(?:x([\da-f]{2})|u([\da-f]{4})|u\{([\da-f]+)\})$/i;

/**
 * Decodes a `\x` or `\u` escape.
 *
 * In a broken escape, U+FFFD replaces:
 * - the whole escape, when it has too few digits or its value is too large;
 * - only the backslash, when it has no digits. The letters are most likely part of a word, as in `C:\users`.
 */
function decodeHexEscape(raw: string): string {
  const [, byte, unit, codePoint] = HEX_ESCAPE.exec(raw) ?? [];
  const digits = byte ?? unit ?? codePoint;
  if (digits !== undefined) {
    const value = parseInt(digits, 16);
    return value <= 0x10ffff ? String.fromCodePoint(value) : REPLACEMENT_CHARACTER;
  }
  const hasDigits = /^\\(?:x|u\{?)[\da-f]/i.test(raw);
  return hasDigits ? REPLACEMENT_CHARACTER : REPLACEMENT_CHARACTER + raw.slice(1);
}
