import type { DecodedPart } from '@internal/utils';

/**
 * The patterns of what can follow the backslash, in the order to try them.
 *
 * They also match an incomplete escape, such as `\u12` or `\x{41`.
 */
const ESCAPE_PATTERNS = [
  /[0-7]{1,3}/,
  /o\{[0-7]+\}?/,
  /x[0-9a-fA-F]+/,
  /x\{[0-9a-fA-F]+\}?/,
  /u[0-9a-fA-F]{1,4}/,
  /u\{[0-9a-fA-F]+\}?/,
  /U[0-9a-fA-F]{1,8}/,
  /N\{[A-Z0-9 -]+\}/,
  // A line splice. C++23 allows spaces before the line break, as GCC and Clang do.
  /[ \t\v\f]*\r?\n/,
  // Any other character, except the letters that have to start one of the escapes above.
  /[^NoUux]/,
];

/**
 * One escape sequence.
 *
 * The final `?` allows a backslash alone, as in `C:\users` or at the end of the content.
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

/** Matches an escape with too few digits, or without its closing brace. */
const INCOMPLETE_ESCAPE = /^\\(?:u[0-9a-fA-F]{1,3}|U[0-9a-fA-F]{1,7}|[oux]\{[0-9a-fA-F]+)$/;

/** Keeps a byte order mark, which is dropped by default. */
const utf8Decoder = new TextDecoder('utf-8', { ignoreBOM: true });

/**
 * Splits the content of a string or char literal into plain text and decoded escapes.
 *
 * Set `isWide` for a literal with the prefix `L`, `u` or `U`. Its octal and hex escapes are characters.
 * In other literals, they are bytes of UTF-8.
 */
export function* decodeEscapes(content: string, isWide: boolean): Generator<DecodedPart> {
  // Splitting on a capture group puts the escapes at the odd indexes.
  const pieces = content.split(ESCAPE_SEQUENCE);
  let i = 0;
  while (i < pieces.length) {
    const rawText = pieces[i];
    if (i % 2 === 0) {
      yield { rawText, text: rawText };
      i++;
      continue;
    }
    const unit = parseCodeUnit(rawText);
    if (unit === undefined) {
      yield { rawText, text: decodeEscape(rawText) };
      i++;
      continue;
    }
    const { text, end } = decodeCharacter(pieces, i, unit, isWide);
    yield { rawText: pieces.slice(i, end).join(''), text };
    i = end;
  }
}

/** Returns the value of an octal or hex escape, or `undefined` for any other escape. */
function parseCodeUnit(rawText: string): number | undefined {
  if (INCOMPLETE_ESCAPE.test(rawText)) return undefined;
  const isOctal = /^\\(?:[0-7]|o\{)/.test(rawText);
  if (!isOctal && !/^\\x./.test(rawText)) return undefined;
  return parseInt(rawText.replace(/[\\ox{}]/g, ''), isOctal ? 8 : 16);
}

/**
 * Decodes the character that starts with the octal or hex escape at `start`, which has the value `first`.
 *
 * - The returned `end` is the index after the last piece of the character.
 * - An escape that doesn't start a valid character is replaced on its own.
 */
function decodeCharacter(
  pieces: readonly string[],
  start: number,
  first: number,
  isWide: boolean,
): { text: string; end: number } {
  const { units, end } = readCodeUnits(pieces, start, first, isWide ? utf16Length(first) : utf8Length(first));
  const text = isWide ? decodeWide(units) : decodeUtf8(units);
  return text === REPLACEMENT_CHARACTER ? { text, end: start + 1 } : { text, end };
}

/**
 * Reads up to `count` octal and hex escapes that follow each other, where the one at `start` has the value `first`.
 *
 * A line splice between them is skipped.
 */
function readCodeUnits(
  pieces: readonly string[],
  start: number,
  first: number,
  count: number,
): { units: number[]; end: number } {
  const units = [first];
  let end = start + 1;
  for (let i = start + 2; i < pieces.length && units.length < count; i += 2) {
    if (pieces[i - 1]) break;
    const unit = parseCodeUnit(pieces[i]);
    if (unit !== undefined) {
      units.push(unit);
      end = i + 1;
    } else if (!isLineSplice(pieces[i])) {
      break;
    }
  }
  return { units, end };
}

/** Returns how many bytes the UTF-8 character that starts with `first` has. */
function utf8Length(first: number): number {
  if (first < 0xc0) return 1;
  if (first < 0xe0) return 2;
  if (first < 0xf0) return 3;
  return 4;
}

function utf16Length(first: number): number {
  return isHighSurrogate(first) ? 2 : 1;
}

function decodeUtf8(units: readonly number[]): string {
  if (units.some((unit) => unit > 0xff)) return REPLACEMENT_CHARACTER;
  const text = utf8Decoder.decode(Uint8Array.from(units));
  return text.includes(REPLACEMENT_CHARACTER) ? REPLACEMENT_CHARACTER : text;
}

function decodeWide(units: readonly number[]): string {
  const [first, second] = units;
  if (isHighSurrogate(first) && second >= 0xdc00 && second <= 0xdfff) return String.fromCharCode(first, second);
  return decodeCodePoint(first);
}

function isHighSurrogate(value: number): boolean {
  return value >= 0xd800 && value <= 0xdbff;
}

function isLineSplice(rawText: string): boolean {
  return rawText.endsWith('\n');
}

/**
 * Decodes one match of `ESCAPE_SEQUENCE`, other than an octal or hex escape.
 *
 * - An unknown letter only loses its backslash, as in GCC and Clang.
 * - An escape that isn't valid C or C++ is replaced.
 */
function decodeEscape(rawText: string): string {
  if (isLineSplice(rawText)) return '';
  if (rawText === '\\' || INCOMPLETE_ESCAPE.test(rawText)) return REPLACEMENT_CHARACTER;
  const body = rawText.slice(1);
  if (body.length < 2) return CONTROL_ESCAPES.get(body) ?? body;
  // Finding the character of a named escape would take the Unicode name table.
  if (body.startsWith('N')) return REPLACEMENT_CHARACTER;
  return decodeCodePoint(parseInt(body.slice(1).replace(/[{}]/g, ''), 16));
}

function decodeCodePoint(value: number): string {
  const isCharacter = value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff);
  return isCharacter ? String.fromCodePoint(value) : REPLACEMENT_CHARACTER;
}
