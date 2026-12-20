import type { ParsedText, SourceMap } from '@cspell/cspell-types';

import { decodeEntity } from './satteri/index.ts';

/** A stretch of clean text, and the part of the file it comes from. */
export interface Unit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  /** True if it's written as an HTML entity, such as `&eacute;`. */
  readonly isEntity?: boolean;
}

/**
 * How the source is written.
 *
 * - `text`: with escapes and HTML entities.
 * - `literal`: as it is.
 * - `tableCell`: as it is, with each `|` escaped.
 */
export type Notation = 'text' | 'literal' | 'tableCell';

const escapes = {
  text: /\\[!-/:-@[-`{-~]|&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{0,31});/g,
  tableCell: /\\\|/g,
};

/** The markers of quotes and the indentation, which can come before each line but the first. */
const linePrefix = /[ \t>]*/y;

/** Splits a part of the source into lines, without their line breaks and what comes before the text. */
export function* linesOf(source: string, start: number, end: number): Generator<{ start: number; end: number }> {
  for (let from = start; from < end;) {
    const { index, length } = nextLineBreak(source, from, end);
    yield { start: from, end: index };
    if (!length) return;
    linePrefix.lastIndex = index + length;
    linePrefix.test(source);
    from = linePrefix.lastIndex;
  }
}

/** Decodes a part of the source. */
export function decode(source: string, start: number, end: number, notation: Notation): Unit[] {
  if (notation === 'literal') return [unitOf(source, start, end)];
  const units: Unit[] = [];
  let from = start;
  for (const { 0: raw, index } of source.slice(start, end).matchAll(escapes[notation])) {
    const isEntity = raw.startsWith('&');
    const text = isEntity ? decodeEntity(raw) : raw.slice(1);
    if (text === raw) continue;
    const at = start + index;
    if (at > from) units.push(unitOf(source, from, at));
    from = at + raw.length;
    units.push({ start: at, end: from, text, isEntity });
  }
  if (end > from) units.push(unitOf(source, from, end));
  return units;
}

/**
 * Finds where each line of `value` is in `source`.
 *
 * `value` is the content of a block. Each of its lines is at the end of a source line, after any quote markers.
 *
 * Returns `undefined` if a line isn't there.
 */
export function findLines(source: string, start: number, end: number, value: string): Unit[] | undefined {
  const units: Unit[] = [];
  let sourcePos = start;
  let valuePos = 0;
  while (true) {
    const sourceBreak = nextLineBreak(source, sourcePos, end);
    const valueBreak = nextLineBreak(value, valuePos, value.length);
    const line = value.slice(valuePos, valueBreak.index);
    const content = line.trimStart();
    // A tab can be partly indentation. What's left of it is in `value` as spaces, so they aren't in the source.
    const found = source.slice(sourcePos, sourceBreak.index).endsWith(line) ? line : content;
    const at = sourceBreak.index - found.length;
    if (at < sourcePos || !source.startsWith(found, at)) return undefined;
    if (found !== line) units.push({ start: at, end: at, text: line.slice(0, line.length - found.length) });
    units.push(unitOf(source, at, sourceBreak.index));

    if (!valueBreak.length) return units;
    if (!sourceBreak.length) return undefined;
    sourcePos = sourceBreak.index + sourceBreak.length;
    valuePos = valueBreak.index + valueBreak.length;
    units.push({ start: sourceBreak.index, end: sourcePos, text: value.slice(valueBreak.index, valuePos) });
  }
}

export function textOf(units: readonly Unit[]): string {
  return units.map((unit) => unit.text).join('');
}

export function unitOf(source: string, start: number, end: number): Unit {
  return { start, end, text: source.slice(start, end) };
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

/**
 * Turns units into what cspell takes.
 *
 * Gaps between units, such as the `>` of a quote, are in the map but not in the text.
 *
 * Units without text at the end, such as `**`, are only in the range. With them in the map, cspell would report the last word
 * together with its `**`.
 *
 * `offset` is added to the range.
 */
export function toParsedText(source: string, units: readonly Unit[], offset = 0): ParsedText | undefined {
  const start = units[0]?.start;
  const end = units.at(-1)?.end;
  if (start === undefined || end === undefined) return undefined;

  const map = new MapBuilder();
  let previousEnd = start;
  for (const unit of units.slice(0, units.findLastIndex((unit) => unit.text) + 1)) {
    map.add(unit.start - previousEnd, 0, false);
    map.add(unit.end - unit.start, unit.text.length, source.startsWith(unit.text, unit.start));
    previousEnd = unit.end;
  }

  const range = [start + offset, end + offset] as const;
  const text = textOf(units);
  const rawText = source.slice(start, end);
  if (text === rawText) return { text, range };
  return { text, rawText, range, map: map.pairs };
}

/** Builds cspell's map: pairs of a length in the source and the length it has in the text. */
class MapBuilder {
  readonly pairs: SourceMap = [];
  /** The length of the verbatim text at the end of the map, which the next verbatim text is added to. */
  #verbatimLength = 0;

  add(sourceLength: number, textLength: number, isSame: boolean): void {
    if (!sourceLength && !textLength) return;
    const { pairs } = this;
    if (isSame && sourceLength === textLength) {
      if (this.#verbatimLength) pairs.length -= 2;
      this.#verbatimLength += textLength;
      pairs.push(this.#verbatimLength, this.#verbatimLength);
      return;
    }
    // cspell reads equal lengths as verbatim, unless `0, 0` comes first.
    if (sourceLength === textLength) pairs.push(0, 0);
    pairs.push(sourceLength, textLength);
    this.#verbatimLength = 0;
  }
}
