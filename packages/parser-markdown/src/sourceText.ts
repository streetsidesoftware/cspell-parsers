import type { ParsedText, SourceMap } from '@cspell/cspell-types';

import { decodeCharacterReference } from './satteri/index.ts';

/** A stretch of clean text, and the part of the file it comes from. */
export interface Unit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  /** True if `text` is the source itself, so each character has its own place. */
  readonly verbatim: boolean;
}

/**
 * How the source is written.
 *
 * - `text`: with escapes and character references.
 * - `literal`: as it is.
 * - `tableCell`: as it is, with each `|` escaped.
 */
type Notation = 'text' | 'literal' | 'tableCell';

const asciiPunctuation = /[!-/:-@[-`{-~]/;
const characterReference = /&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{0,31});/y;

/** Indentation and quote markers, which Markdown removes from the start of a line. */
const linePrefix = /^[ \t>]*$/;

export function textOf(units: readonly Unit[]): string {
  return units.map((u) => u.text).join('');
}

/** Decodes a part of the source that doesn't span lines. */
export function decode(source: string, start: number, end: number, notation: Notation): Unit[] {
  const units: Unit[] = [];
  let from = start;
  for (let i = start; i < end && notation !== 'literal'; i++) {
    const c = source[i];
    if (c === '\\' && i + 1 < end) {
      const escaped = source[i + 1] ?? '';
      if (notation === 'tableCell' ? escaped !== '|' : !asciiPunctuation.test(escaped)) continue;
      pushVerbatim(units, source, from, i);
      units.push({ start: i, end: i + 2, text: escaped, verbatim: false });
      from = i + 2;
      i++;
    } else if (c === '&' && notation === 'text') {
      characterReference.lastIndex = i;
      const raw = characterReference.exec(source)?.[0];
      if (!raw || i + raw.length > end) continue;
      const text = decodeCharacterReference(raw);
      if (text === raw) continue;
      pushVerbatim(units, source, from, i);
      units.push({ start: i, end: i + raw.length, text, verbatim: false });
      from = i + raw.length;
      i = from - 1;
    }
  }
  pushVerbatim(units, source, from, end);
  return units;
}

function pushVerbatim(units: Unit[], source: string, start: number, end: number): void {
  if (end > start) units.push(verbatimUnit(source, start, end));
}

export interface AlignOptions {
  notation: Notation;
  /** Accepts source lines after the last line of `value`, such as the line that closes a code block. */
  allowMoreLines?: boolean;
}

/**
 * Finds where each character of `value` comes from in `source.slice(start, end)`.
 *
 * `value` is what the Markdown library made of that source. What it removes is always at the start or end of a line:
 * indentation, quote markers, and trailing spaces. So each decoded source line has to end with its line of `value`.
 *
 * Returns `undefined` if it doesn't, rather than a guess.
 */
export function align(
  source: string,
  start: number,
  end: number,
  value: string,
  options: AlignOptions,
): Unit[] | undefined {
  const units: Unit[] = [];
  let lineStart = start;
  let valuePos = 0;
  while (true) {
    const { index: lineEnd, length: breakLength } = nextLineBreak(source, lineStart, end);
    const decoded = decode(source, lineStart, lineEnd, options.notation);
    const decodedText = textOf(decoded);

    // A character reference can decode to a line break, which doesn't end the source line.
    let valueBreak = nextLineBreak(value, valuePos, value.length);
    for (let i = countLineBreaks(decodedText); i > 0; i--) {
      valueBreak = nextLineBreak(value, valueBreak.index + valueBreak.length, value.length);
    }

    const line = alignLine(source, decoded, decodedText, value.slice(valuePos, valueBreak.index));
    if (!line) return undefined;
    for (const unit of line) units.push(unit);

    if (!valueBreak.length) return lineEnd < end && !options.allowMoreLines ? undefined : units;
    if (!breakLength) return undefined;

    const text = value.slice(valueBreak.index, valueBreak.index + valueBreak.length);
    const breakStart = line.at(-1)?.end ?? lineEnd;
    units.push(makeUnit(source, breakStart, lineEnd + breakLength, text));
    valuePos = valueBreak.index + valueBreak.length;
    lineStart = lineEnd + breakLength;
  }
}

function alignLine(source: string, decoded: Unit[], decodedText: string, value: string): Unit[] | undefined {
  if (!value) return linePrefix.test(decodedText) ? [] : undefined;

  const trailing = Math.max(0, trailingBlanks(decodedText) - trailingBlanks(value));
  const trimmedText = decodedText.slice(0, decodedText.length - trailing);
  const [trimmed] = splitUnits(source, decoded, trimmedText.length);

  if (trimmedText.endsWith(value)) {
    const prefixLength = trimmedText.length - value.length;
    if (!linePrefix.test(trimmedText.slice(0, prefixLength))) return undefined;
    return splitUnits(source, trimmed, prefixLength)[1];
  }
  return alignPartialTab(source, trimmed, trimmedText, value);
}

/**
 * Handles a tab that's partly indentation: only the columns that are left over are in `value`, as spaces.
 *
 * The tab can also be in front of the source we were given.
 */
function alignPartialTab(source: string, units: Unit[], text: string, value: string): Unit[] | undefined {
  let common = 0;
  while (common < Math.min(value.length, text.length) && text.at(-1 - common) === value.at(-1 - common)) common++;
  const spaces = value.slice(0, value.length - common);
  if (!/^ {1,3}$/.test(spaces)) return undefined;

  const tab = text.length - common - 1;
  if (tab >= 0 && (text[tab] !== '\t' || !linePrefix.test(text.slice(0, tab)))) return undefined;
  const [before, rest] = splitUnits(source, units, tab + 1);
  const end = rest[0]?.start ?? before.at(-1)?.end;
  if (end === undefined) return undefined;
  return [{ start: tab < 0 ? end : end - 1, end, text: spaces, verbatim: false }, ...rest];
}

/**
 * Splits `units` where their text is `length` long.
 *
 * A unit that isn't verbatim is never split. It goes to the second part.
 */
export function splitUnits(source: string, units: readonly Unit[], length: number): [Unit[], Unit[]] {
  let left = length;
  for (const [i, unit] of units.entries()) {
    if (left >= unit.text.length) {
      left -= unit.text.length;
      continue;
    }
    if (!left || !unit.verbatim) return [units.slice(0, i), units.slice(i)];
    const at = unit.start + left;
    return [
      [...units.slice(0, i), verbatimUnit(source, unit.start, at)],
      [verbatimUnit(source, at, unit.end), ...units.slice(i + 1)],
    ];
  }
  return [[...units], []];
}

export function verbatimUnit(source: string, start: number, end: number): Unit {
  return { start, end, text: source.slice(start, end), verbatim: true };
}

export function makeUnit(source: string, start: number, end: number, text: string): Unit {
  return { start, end, text, verbatim: source.slice(start, end) === text };
}

/**
 * Finds the first line break.
 *
 * If there is none, its index is `end` and its length is 0.
 */
export function nextLineBreak(text: string, from: number, end: number): { index: number; length: number } {
  for (let i = from; i < end; i++) {
    if (text[i] === '\n') return { index: i, length: 1 };
    if (text[i] === '\r') return { index: i, length: text[i + 1] === '\n' && i + 1 < end ? 2 : 1 };
  }
  return { index: end, length: 0 };
}

function countLineBreaks(text: string): number {
  return text.match(/\r\n|\n|\r/g)?.length ?? 0;
}

function trailingBlanks(text: string): number {
  return text.length - trimmedEndLength(text, ' \t');
}

/**
 * Counts how long `text` is without the `characters` at its end.
 *
 * A regular expression for this takes quadratic time on a long run of them that isn't at the end.
 */
export function trimmedEndLength(text: string, characters: string): number {
  let length = text.length;
  while (length > 0 && characters.includes(text.charAt(length - 1))) length--;
  return length;
}

const endsWithLetter = /[\p{L}\p{M}\p{N}]$/u;
const startsWithLetter = /^[\p{L}\p{M}\p{N}]/u;

/**
 * Turns units into what cspell takes.
 *
 * Gaps between units, such as `**`, are in the map but not in the text.
 *
 * `offset` is added to the range.
 */
export function toParsedText(source: string, units: readonly Unit[], offset = 0): ParsedText | undefined {
  const first = units.findIndex((u) => u.text);
  const last = units.findLastIndex((u) => u.text);
  const start = units[first]?.start;
  const end = units[last]?.end;
  if (start === undefined || end === undefined) return undefined;

  const map = new MapBuilder();
  let previous: Unit | undefined;
  for (const unit of units.slice(first, last + 1)) {
    if (!unit.text) continue;
    const gap = unit.start - (previous?.end ?? unit.start);
    const { length } = unit.text;
    if (gap && previous && endsWithLetter.test(previous.text.slice(-2)) && !startsWithLetter.test(unit.text)) {
      // The gap follows a word, so it's joined to the character after it. cspell would count it as part of the word.
      const head = unit.verbatim ? 1 : length;
      map.add(unit.verbatim ? gap + 1 : gap + unit.end - unit.start, head, false);
      map.add(length - head, length - head, true);
    } else {
      map.add(gap, 0, false);
      map.add(unit.end - unit.start, length, unit.verbatim);
    }
    previous = unit;
  }

  const range = [start + offset, end + offset] as const;
  const text = textOf(units);
  if (map.isIdentity) return { text, range };
  return { text, rawText: source.slice(start, end), range, map: map.pairs };
}

/** Builds cspell's map: pairs of a length in the source and the length it has in the text. */
class MapBuilder {
  readonly pairs: SourceMap = [];
  isIdentity = true;
  /** The length of the verbatim text at the end of the map, which the next verbatim text is added to. */
  #verbatimLength = 0;

  add(sourceLength: number, textLength: number, verbatim: boolean): void {
    if (!sourceLength && !textLength) return;
    const { pairs } = this;
    if (verbatim) {
      if (this.#verbatimLength) pairs.length -= 2;
      this.#verbatimLength += textLength;
      pairs.push(this.#verbatimLength, this.#verbatimLength);
      return;
    }
    // cspell reads equal lengths as verbatim, unless `0, 0` comes first.
    if (sourceLength === textLength) pairs.push(0, 0);
    pairs.push(sourceLength, textLength);
    this.#verbatimLength = 0;
    this.isIdentity = false;
  }
}
