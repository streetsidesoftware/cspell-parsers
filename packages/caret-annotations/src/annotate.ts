import type { Line } from './lines.ts';
import { splitLines } from './lines.ts';
import { maskLine } from './mask.ts';
import type { RenderSettings } from './render.ts';
import { formatRow, renderText } from './render.ts';
import type { Transform } from './transform.ts';
import { readTransform } from './transform.ts';
import type { Annotation, TextRange } from './types.ts';
import { wrapLabel, wrapText } from './wrap.ts';

/** The width of a prefix and the space after it. */
const prefixWidth = 2;

const labelIndent = 2;

export interface AnnotateSettings extends RenderSettings {
  /** The number of annotations after which the source line is repeated, or `Infinity` for never. */
  repeatAfter: number;
  mask: boolean;
  /** The number of columns that a row may take, or `Infinity` to never wrap. */
  screenWidth: number;
  /** The number of columns of `screenWidth` that a source line leaves free for labels. */
  labelWidth: number;
  /** Returns the width of the margin that a line's rows will get. */
  marginWidth: (lineIndex: number) => number;
}

/** A source line as it's written, with the rows under it. */
export interface AnnotatedLine {
  /** The whole line, or its first part when the line is wrapped. */
  sourceLine: string;
  /** The rows under `sourceLine`, the other parts of a wrapped line included. */
  rows: string[];
  /** Whether any row shows an annotation or the mask. */
  isAnnotated: boolean;
}

/** An annotation that still has rows to write. */
interface OpenAnnotation extends Transform {
  annotation: Annotation;
  /** The annotation's range, without any line breaks it ends with. */
  range: TextRange;
  /** How many of `emitted` end before the line being written. */
  emittedPassed: number;
  /** How many of `changedLines` are written already. */
  changedLinesWritten: number;
}

/** A source line, or a part of a wrapped one, with what's needed to place rows under it. */
interface PlacedLine extends Line {
  /** The text as it's shown. */
  text: string;
  /** The column of each code unit of the line, and of its end. */
  columns: number[];
  /** The last offset where an annotation can end on this line. */
  lastEnd: number;
  isLast: boolean;
}

/**
 * Writes the rows of each source line.
 *
 * Reads the annotations as it goes, one past those that start on the line it returns.
 */
export function* annotateLines(
  source: string,
  annotations: Iterable<Annotation>,
  settings: AnnotateSettings,
): Generator<AnnotatedLine> {
  const upcoming = annotations[Symbol.iterator]();
  let next = upcoming.next();
  let open: OpenAnnotation[] = [];
  let lineIndex = 0;

  for (const sourceLine of splitLines(source)) {
    const rowWidth = settings.screenWidth - settings.marginWidth(lineIndex++) - prefixWidth;
    const line = placeLine(source, sourceLine, settings);

    while (!next.done && (line.isLast || next.value.range[0] < line.next)) {
      open.push(openAnnotation(source, next.value));
      next = upcoming.next();
    }

    const mask = settings.mask ? maskLine(source.slice(...line.range), emittedOnLine(open, line)) : [];
    const rows: string[] = [];
    let isAnnotated = false;

    for (const part of lineParts(source, line, rowWidth - settings.labelWidth, settings)) {
      const partRows = [...maskRows(mask, line, part), ...rowsUnder(open, part, rowWidth, settings)];
      rows.push(formatRow(rows.length ? '|' : '>', 0, part.text), ...partRows);
      isAnnotated ||= partRows.length > 0;
      open = open.filter((item) => startsAfter(item, part) || !endsOnLine(item, part));
    }

    const [firstRow, ...otherRows] = rows;
    yield { sourceLine: firstRow, rows: otherRows, isAnnotated };
  }
}

function placeLine(source: string, line: Line, settings: RenderSettings): PlacedLine {
  const { range, next } = line;
  const { text, columns } = renderText(source.slice(...range), 0, settings);
  return { range, next, text, columns, lastEnd: next - 1, isLast: next === source.length };
}

/** Splits a line into parts that fit in a number of columns. */
function* lineParts(
  source: string,
  line: PlacedLine,
  maxColumns: number,
  settings: RenderSettings,
): Generator<PlacedLine> {
  const lineStart = line.range[0];
  const sourceText = source.slice(...line.range);
  const parts = wrapText(sourceText, line.columns, maxColumns);
  if (parts.length === 1) return yield line;

  for (const [start, end] of parts) {
    const startColumn = line.columns[start];
    const { text, columns } = renderText(sourceText.slice(start, end), startColumn, settings);
    const isEnd = end === sourceText.length;
    yield {
      range: [lineStart + start, lineStart + end],
      next: isEnd ? line.next : lineStart + end,
      text,
      columns: columns.map((column) => column - startColumn),
      lastEnd: isEnd ? line.lastEnd : lineStart + end,
      isLast: isEnd && line.isLast,
    };
  }
}

/** Writes the rows of each annotation on a line, with the line repeated between them. */
function* rowsUnder(
  open: OpenAnnotation[],
  line: PlacedLine,
  rowWidth: number,
  settings: AnnotateSettings,
): Generator<string> {
  let count = 0;
  for (const item of open) {
    if (startsAfter(item, line)) continue;
    const rows = [...annotationRows(item, line, rowWidth, settings)];
    if (!rows.length) continue;
    if (count > 0 && count % settings.repeatAfter === 0) yield formatRow('^', 0, line.text);
    yield* rows;
    ++count;
  }
}

/** Returns for each code unit of a line whether an annotation emits it. */
function emittedOnLine(open: OpenAnnotation[], line: PlacedLine): boolean[] {
  const [lineStart, lineEnd] = line.range;
  const isEmitted = new Array<boolean>(lineEnd - lineStart).fill(false);
  for (const { emitted, emittedPassed } of open) {
    for (let i = emittedPassed; i < emitted.length && emitted[i][0] < lineEnd; ++i) {
      const [start, end] = emitted[i];
      isEmitted.fill(true, Math.max(start - lineStart, 0), Math.max(end - lineStart, 0));
    }
  }
  return isEmitted;
}

/** Writes the row for a part of a line's mask, when there's anything to show. */
function* maskRows(mask: boolean[], line: PlacedLine, part: PlacedLine): Generator<string> {
  const [start, end] = part.range;
  const offset = start - line.range[0];
  let marks = '';
  for (let i = 0; i < end - start; ++i) {
    marks += (mask[offset + i] ? '-' : ' ').repeat(part.columns[i + 1] - part.columns[i]);
  }
  if (marks.trim()) yield formatRow('#', 0, marks);
}

function openAnnotation(source: string, annotation: Annotation): OpenAnnotation {
  const [start, rangeEnd] = annotation.range;
  let end = rangeEnd;
  if (end > start && source[end - 1] === '\r' && source[end] === '\n') --end;
  while (end > start && source[end - 1] === '\n') {
    --end;
    if (end > start && source[end - 1] === '\r') --end;
  }
  const transform = readTransform(source, annotation);
  return { annotation, range: [start, end], ...transform, emittedPassed: 0, changedLinesWritten: 0 };
}

function* annotationRows(
  item: OpenAnnotation,
  line: PlacedLine,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const [start, end] = item.range;
  const [lineStart, lineEnd] = line.range;
  const isEmpty = start === end;
  const part: TextRange = [Math.max(start, lineStart), Math.min(end, lineEnd)];
  if (!isEmpty && part[0] >= part[1]) return;

  const marks = isEmpty ? '^' : marksUnder(item, line, part);
  const column = columnAt(line, part[0]);
  const isFinal = endsOnLine(item, line);

  if (isFinal) {
    yield* labelAndAttributeRows(item.annotation, marks, column, rowWidth, settings);
  } else {
    yield formatRow('#', column, `${marks} \\`);
  }

  // Without a caret to stand under, transformed text waits for the next line that has one.
  const firstCaret = marks.indexOf('^');
  if (firstCaret < 0 && !isFinal) return;
  const beforeOffset = isFinal ? Infinity : line.next;
  yield* transformRows(item, beforeOffset, column + Math.max(firstCaret, 0), rowWidth, settings);
}

/** Writes the labels and attributes next to the marks, or below them when they don't all fit. */
function* labelAndAttributeRows(
  annotation: Annotation,
  marks: string,
  column: number,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const labels = annotation.labels;
  const attributes = Object.entries(annotation.attributes ?? {});
  const texts = [labels.join(' '), ...attributes.map(([name, value]) => `${name}: ${value}`)];
  const labelColumn = column + marks.length + 1;

  if (texts.some((text) => labelColumn + countColumns(text, settings) > rowWidth)) {
    yield formatRow('#', column, marks);
    for (const text of [...labels, ...texts.slice(1)]) yield* wrappedLabelRows(text, column, rowWidth, settings);
    return;
  }

  const shownLabels = labels.map((label) => renderLabel(label, settings));
  yield formatRow('#', column, `${marks} ${shownLabels.join(' ')}`);
  for (const [name, value] of attributes) {
    yield formatRow('#', labelColumn, `${renderLabel(name, settings)}: ${renderLabel(value, settings)}`);
  }
}

/** Writes a label or an attribute, with a `\` at the end of each row that continues. */
function* wrappedLabelRows(
  text: string,
  column: number,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const { columns } = renderText(text, 0, settings);
  for (const [start, end] of wrapLabel(text, columns, rowWidth - column, labelIndent)) {
    const shown = renderText(text.slice(start, end), columns[start], settings).text;
    yield formatRow('#', start ? column + labelIndent : column, end < text.length ? `${shown}\\` : shown);
  }
}

/** Renders a label, or the name or value of an attribute. */
function renderLabel(text: string, settings: RenderSettings): string {
  return renderText(text, 0, settings).text;
}

function countColumns(text: string, settings: RenderSettings): number {
  return renderText(text, 0, settings).columns[text.length];
}

/** Writes the transformed lines that start before a source offset and aren't written yet. */
function* transformRows(
  item: OpenAnnotation,
  beforeOffset: number,
  column: number,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const { changedLines } = item;
  while (item.changedLinesWritten < changedLines.length) {
    const { position, text } = changedLines[item.changedLinesWritten];
    if (position >= beforeOffset) return;
    const { columns } = renderText(text, column, settings);
    for (const [start, end] of wrapText(text, columns, rowWidth - column)) {
      yield formatRow('=', column, renderText(text.slice(start, end), columns[start], settings).text);
    }
    ++item.changedLinesWritten;
  }
}

/** Returns the marks under a part of a line. */
function marksUnder(item: OpenAnnotation, line: PlacedLine, part: TextRange): string {
  const { emitted } = item;
  const [start, end] = part;
  while (item.emittedPassed < emitted.length && emitted[item.emittedPassed][1] <= start) ++item.emittedPassed;

  let caretStart = end;
  let caretEnd = end;
  for (let i = item.emittedPassed; i < emitted.length && emitted[i][0] < end; ++i) {
    if (i === item.emittedPassed) caretStart = Math.max(emitted[i][0], start);
    caretEnd = Math.min(emitted[i][1], end);
  }

  return (
    '-'.repeat(columnAt(line, caretStart) - columnAt(line, start)) +
    '^'.repeat(columnAt(line, caretEnd) - columnAt(line, caretStart)) +
    '-'.repeat(columnAt(line, end) - columnAt(line, caretEnd))
  );
}

function endsOnLine(item: OpenAnnotation, line: PlacedLine): boolean {
  return line.isLast || item.range[1] <= line.lastEnd;
}

function startsAfter(item: OpenAnnotation, line: PlacedLine): boolean {
  return !line.isLast && item.range[0] >= line.next;
}

/**
 * Returns the column of a source offset.
 *
 * An offset in or after the line break is at the end of the line.
 */
function columnAt(line: PlacedLine, offset: number): number {
  const [start, end] = line.range;
  return line.columns[Math.min(offset, end) - start];
}
