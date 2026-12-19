import type { RenderedText } from './render.ts';
import type { TextRange } from './types.ts';

const regExpBreakableSpace = /[[\t\p{Zs}]--[\u00a0\u2007\u202f]]/v;
const regExpNoBreakSpace = /[\u00a0\u2007\u202f]/;
const regExpStartsWithMark = /^\p{Mark}/v;
const regExpEndsWithPunctuation = /[\p{Punctuation}\p{Symbol}]$/v;

/**
 * Splits a line of text into parts that fit in a number of columns.
 *
 * A part ends at the last place that fits:
 *
 * - before a space
 * - otherwise, after punctuation or a symbol
 * - otherwise, anywhere but next to a no-break space or before a combining mark
 * - otherwise, after any character
 *
 * Each part has some text, even when only its indentation fits.
 *
 * Whitespace that a row ends with isn't written, so it doesn't need to fit.
 *
 * @param rendered - The text as it's shown.
 */
export function wrapText(text: string, rendered: RenderedText, maxColumns: number): TextRange[] {
  const { columns } = rendered;
  const trimmedColumns = rendered.text.length - rendered.text.trimEnd().length;
  const endColumn = columns[text.length] - trimmedColumns;
  const parts: TextRange[] = [];
  let start = 0;

  while (endColumn - columns[start] > maxColumns) {
    const end = partEnd(text, start, lastOffsetWithin(columns, start, maxColumns));
    if (columns[end] >= endColumn) break;
    parts.push([start, end]);
    start = end;
  }

  parts.push([start, text.length]);
  return parts;
}

/**
 * Splits a label into parts that fit in a number of columns.
 *
 * A part ends after the last `.` that fits, or else anywhere but next to a no-break space or before a combining mark.
 *
 * Each part but the last leaves a column for the `\` after it.
 *
 * @param indent - The number of columns that each part after the first is indented by.
 */
export function wrapLabel(text: string, columns: number[], maxColumns: number, indent: number): TextRange[] {
  const parts: TextRange[] = [];
  let start = 0;
  let availableColumns = maxColumns;

  while (columns[text.length] - columns[start] > availableColumns) {
    const lastFittingOffset = lastOffsetWithin(columns, start, availableColumns - 1);
    const afterDot = text.lastIndexOf('.', lastFittingOffset - 1) + 1;
    const end = afterDot > start ? afterDot : characterEnd(text, start, lastFittingOffset);
    if (end >= text.length) break;
    parts.push([start, end]);
    start = end;
    availableColumns = maxColumns - indent;
  }

  parts.push([start, text.length]);
  return parts;
}

/** Returns the last offset up to `limit` where the text can break, after at least one character. */
function characterEnd(text: string, start: number, limit: number): number {
  return findLastOffset(start + 1, limit, (offset) => canBreak(text, offset)) ?? wholeCharacterEnd(text, start, limit);
}

function partEnd(text: string, start: number, lastFittingOffset: number): number {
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

/** Returns the last offset that is at most `maxColumns` after the start. */
function lastOffsetWithin(columns: number[], start: number, maxColumns: number): number {
  let offset = start;
  while (offset + 1 < columns.length && columns[offset + 1] - columns[start] <= maxColumns) ++offset;
  return offset;
}
