import type { Line } from './lines.ts';
import { splitLines } from './lines.ts';
import type { RenderSettings } from './render.ts';
import { formatRow, renderText } from './render.ts';
import type { Transform } from './transform.ts';
import { readTransform } from './transform.ts';
import type { Annotation, TextRange } from './types.ts';

/** A source line as it's written, with the rows under it. */
export interface AnnotatedLine {
  sourceLine: string;
  rows: string[];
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

/** A source line with what's needed to place rows under it. */
interface PlacedLine extends Line {
  /** The column of each code unit of the line, and of its end. */
  columns: number[];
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
  settings: RenderSettings,
): Generator<AnnotatedLine> {
  const upcoming = annotations[Symbol.iterator]();
  let next = upcoming.next();
  let open: OpenAnnotation[] = [];

  for (const sourceLine of splitLines(source)) {
    const { text, columns } = renderText(source.slice(...sourceLine.range), 0, settings);
    const line: PlacedLine = { ...sourceLine, columns, isLast: sourceLine.next === source.length };

    while (!next.done && (line.isLast || next.value.range[0] < line.next)) {
      open.push(openAnnotation(source, next.value));
      next = upcoming.next();
    }

    const rows = open.flatMap((item) => [...annotationRows(item, line, settings)]);
    open = open.filter((item) => !endsOnLine(item, line));
    yield { sourceLine: formatRow('>', 0, text), rows };
  }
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

function* annotationRows(item: OpenAnnotation, line: PlacedLine, settings: RenderSettings): Generator<string> {
  const [start, end] = item.range;
  const [lineStart, lineEnd] = line.range;
  const isEmpty = start === end;
  const part: TextRange = [Math.max(start, lineStart), Math.min(end, lineEnd)];
  if (!isEmpty && part[0] >= part[1]) return;

  const marks = isEmpty ? '^' : marksUnder(item, line, part);
  const column = columnAt(line, part[0]);
  const isFinal = endsOnLine(item, line);

  if (isFinal) {
    yield* labelAndAttributeRows(item.annotation, marks, column, settings);
  } else {
    yield formatRow('#', column, `${marks} \\`);
  }

  // Without a caret to stand under, transformed text waits for the next line that has one.
  const firstCaret = marks.indexOf('^');
  if (firstCaret < 0 && !isFinal) return;
  const beforeOffset = isFinal ? Infinity : line.next;
  yield* transformRows(item, beforeOffset, column + Math.max(firstCaret, 0), settings);
}

function* labelAndAttributeRows(
  annotation: Annotation,
  marks: string,
  column: number,
  settings: RenderSettings,
): Generator<string> {
  const { labels, attributes = {} } = annotation;
  const shownLabels = labels.map((label) => renderLabel(label, settings));
  yield formatRow('#', column, `${marks} ${shownLabels.join(' ')}`);

  const labelColumn = column + marks.length + 1;
  for (const [name, value] of Object.entries(attributes)) {
    yield formatRow('#', labelColumn, `${renderLabel(name, settings)}: ${renderLabel(value, settings)}`);
  }
}

/** Renders a label, or the name or value of an attribute. */
function renderLabel(text: string, settings: RenderSettings): string {
  return renderText(text, 0, settings).text;
}

/** Writes the transformed lines that start before a source offset and aren't written yet. */
function* transformRows(
  item: OpenAnnotation,
  beforeOffset: number,
  column: number,
  settings: RenderSettings,
): Generator<string> {
  const { changedLines } = item;
  while (item.changedLinesWritten < changedLines.length) {
    const { position, text } = changedLines[item.changedLinesWritten];
    if (position >= beforeOffset) return;
    yield formatRow('=', column, renderText(text, column, settings).text);
    ++item.changedLinesWritten;
  }
}

/** Returns the marks under a part of a line. */
function marksUnder(item: OpenAnnotation, line: PlacedLine, part: TextRange): string {
  const { emitted } = item;
  const [start, end] = part;
  while (item.emittedPassed < emitted.length && emitted[item.emittedPassed][1] <= start) ++item.emittedPassed;

  let carets: TextRange = [end, end];
  for (let i = item.emittedPassed; i < emitted.length && emitted[i][0] < end; ++i) {
    const caretStart = i === item.emittedPassed ? Math.max(emitted[i][0], start) : carets[0];
    carets = [caretStart, Math.min(emitted[i][1], end)];
  }

  return (
    '-'.repeat(columnAt(line, carets[0]) - columnAt(line, start)) +
    '^'.repeat(columnAt(line, carets[1]) - columnAt(line, carets[0])) +
    '-'.repeat(columnAt(line, end) - columnAt(line, carets[1]))
  );
}

function endsOnLine(item: OpenAnnotation, line: PlacedLine): boolean {
  return line.isLast || item.range[1] < line.next;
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
