import type { RenderedText } from './render.ts';
import type { TextRange } from './types.ts';

const regExpBreakableSpace = /[[\t\p{Zs}]--[\u00a0\u2007\u202f]]/v;
const regExpNoBreakSpace = /[\u00a0\u2007\u202f]/;
const regExpStartsWithMark = /^\p{Mark}/v;
const regExpEndsWithPunctuation = /[\p{Punctuation}\p{Symbol}]$/v;

/**
 * Splits a line of text into line segments that fit in a number of columns.
 *
 * A line segment ends at the last place that fits:
 *
 * - before a space
 * - otherwise, after punctuation or a symbol
 * - otherwise, anywhere but next to a no-break space or before a combining mark
 * - otherwise, after any character
 *
 * Each line segment has some text, even when only its indentation fits.
 *
 * Whitespace that a row ends with isn't written, so it doesn't need to fit.
 *
 * @param rendered - The text as it's shown.
 */
export function wrapText(text: string, rendered: RenderedText, maxWidth: number): TextRange[] {
  const { columns } = rendered;
  const trailingSpaceWidth = rendered.text.length - rendered.text.trimEnd().length;
  const endColumn = columns[text.length] - trailingSpaceWidth;
  const lineSegments: TextRange[] = [];
  let start = 0;

  while (endColumn - columns[start] > maxWidth) {
    const end = lineSegmentEnd(text, start, lastOffsetWithin(columns, start, maxWidth));
    if (columns[end] >= endColumn) break;
    lineSegments.push([start, end]);
    start = end;
  }

  lineSegments.push([start, text.length]);
  return lineSegments;
}

/**
 * Splits a label into ranges that fit in a number of columns.
 *
 * A range ends after the last `.` that fits, or else anywhere but next to a no-break space or before a combining mark.
 *
 * Each range but the last leaves a column for the `\` after it.
 *
 * @param indent - The number of columns that each range after the first is indented by.
 */
export function wrapLabel(text: string, columns: number[], maxWidth: number, indent: number): TextRange[] {
  const ranges: TextRange[] = [];
  let start = 0;
  let availableWidth = maxWidth;

  while (columns[text.length] - columns[start] > availableWidth) {
    const lastFittingOffset = lastOffsetWithin(columns, start, availableWidth - 1);
    const afterDot = text.lastIndexOf('.', lastFittingOffset - 1) + 1;
    const end = afterDot > start ? afterDot : lastBreakWithin(text, start, lastFittingOffset);
    if (end >= text.length) break;
    ranges.push([start, end]);
    start = end;
    availableWidth = maxWidth - indent;
  }

  ranges.push([start, text.length]);
  return ranges;
}

/** Returns the last offset up to `limit` where the text can break, after at least one character. */
function lastBreakWithin(text: string, start: number, limit: number): number {
  return findLastOffset(start + 1, limit, (offset) => canBreak(text, offset)) ?? wholeCharacterEnd(text, start, limit);
}

function lineSegmentEnd(text: string, start: number, lastFittingOffset: number): number {
  let textStart = start;
  while (textStart < text.length && regExpBreakableSpace.test(text[textStart])) ++textStart;
  if (textStart === text.length) textStart = start;
  const firstBreak = wholeCharacterEnd(text, textStart, textStart);
  const lastBreak = Math.max(firstBreak, lastFittingOffset);

  return (
    findLastOffset(firstBreak, lastBreak, (offset) => isBeforeSpace(text, offset)) ??
    findLastOffset(firstBreak, lastBreak, (offset) => canBreak(text, offset) && isAfterPunctuation(text, offset)) ??
    findLastOffset(firstBreak, lastBreak, (offset) => canBreak(text, offset)) ??
    wholeCharacterEnd(text, textStart, lastBreak)
  );
}

function findLastOffset(first: number, last: number, isMatch: (offset: number) => boolean): number | undefined {
  for (let offset = last; offset >= first; --offset) {
    if (isMatch(offset)) return offset;
  }
  return undefined;
}

/** Only the first space of several counts, so the others stay with it. */
function isBeforeSpace(text: string, offset: number): boolean {
  return regExpBreakableSpace.test(text[offset]) && !regExpBreakableSpace.test(text[offset - 1]);
}

function isAfterPunctuation(text: string, offset: number): boolean {
  return regExpEndsWithPunctuation.test(text.slice(Math.max(offset - 2, 0), offset));
}

function canBreak(text: string, offset: number): boolean {
  return (
    !isInsidePair(text, offset) &&
    !regExpStartsWithMark.test(text.slice(offset, offset + 2)) &&
    !regExpNoBreakSpace.test(text.slice(offset - 1, offset + 1))
  );
}

/** Returns the last offset up to `limit` that doesn't split a surrogate pair, after at least one character. */
function wholeCharacterEnd(text: string, start: number, limit: number): number {
  const end = Math.max(limit, start + 1);
  if (!isInsidePair(text, end)) return end;
  return end - 1 > start ? end - 1 : end + 1;
}

function isInsidePair(text: string, offset: number): boolean {
  return (text.codePointAt(offset - 1) ?? 0) > 0xffff;
}

/** Returns the last offset that is at most `maxWidth` after the start. */
function lastOffsetWithin(columns: number[], start: number, maxWidth: number): number {
  let offset = start;
  while (offset + 1 < columns.length && columns[offset + 1] - columns[start] <= maxWidth) ++offset;
  return offset;
}
