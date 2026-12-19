import type { LineSpan } from './lines.ts';
import { splitLines } from './lines.ts';
import type { RenderSettings } from './render.ts';
import { formatRow, renderText } from './render.ts';
import type { TransformedLine } from './transform.ts';
import { readTransform } from './transform.ts';
import type { Annotation } from './types.ts';

/** A source line as it's written, with the rows under it. */
export interface AnnotatedLine {
  sourceLine: string;
  rows: string[];
}

/** An annotation that still has rows to write. */
interface OpenAnnotation {
  annotation: Annotation;
  start: number;
  /** The end of the range, before any line breaks it ends with. */
  end: number;
  emittedStart: number;
  emittedEnd: number;
  changedLines: TransformedLine[];
  /** How many of `changedLines` are written already. */
  changedLinesWritten: number;
}

/** A source line with what's needed to place rows under it. */
interface PlacedLine extends LineSpan {
  /** The column of each code unit of the line, and of its end. */
  columns: number[];
  isLast: boolean;
}

/** Writes the rows of each source line. Takes an annotation only when it reaches the line where it starts. */
export function* annotateLines(
  source: string,
  annotations: Iterable<Annotation>,
  settings: RenderSettings,
): Generator<AnnotatedLine> {
  const upcoming = annotations[Symbol.iterator]();
  let next = upcoming.next();
  let open: OpenAnnotation[] = [];

  for (const span of splitLines(source)) {
    const { text, columns } = renderText(source.slice(span.start, span.end), 0, settings);
    const line: PlacedLine = { ...span, columns, isLast: span.next === source.length };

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
  while (end > start && source[end - 1] === '\n') end -= end - 1 > start && source[end - 2] === '\r' ? 2 : 1;
  return { annotation, start, end, ...readTransform(source, annotation), changedLinesWritten: 0 };
}

function* annotationRows(item: OpenAnnotation, line: PlacedLine, settings: RenderSettings): Generator<string> {
  const { annotation, start, end } = item;
  const isEmpty = start === end;
  const from = Math.max(start, line.start);
  const to = Math.min(end, line.end);
  if (!isEmpty && from >= to) return;

  const column = columnAt(line, from);
  const { marks, firstCaret } = isEmpty ? { marks: '^', firstCaret: 0 } : marksBetween(item, line, from, to);
  const isFinal = endsOnLine(item, line);
  const labels = isFinal ? annotation.labels.map((label) => renderText(label, 0, settings).text).join(' ') : '\\';
  yield formatRow('#', column, `${marks} ${labels}`);

  if (isFinal) {
    const labelColumn = column + marks.length + 1;
    for (const [name, value] of Object.entries(annotation.attributes ?? {})) {
      const attribute = `${renderText(name, 0, settings).text}: ${renderText(value, 0, settings).text}`;
      yield formatRow('#', labelColumn, attribute);
    }
  }

  // Without a caret to stand under, transformed text waits for the next line that has one.
  if (firstCaret < 0 && !isFinal) return;
  const textColumn = column + Math.max(firstCaret, 0);
  for (; item.changedLinesWritten < item.changedLines.length; ++item.changedLinesWritten) {
    const changed = item.changedLines[item.changedLinesWritten];
    if (!isFinal && changed.position >= line.next) return;
    yield formatRow('=', textColumn, renderText(changed.text, textColumn, settings).text);
  }
}

/** The marks under a part of a line, and the index of the first `^` in them, or -1. */
function marksBetween(
  item: OpenAnnotation,
  line: PlacedLine,
  from: number,
  to: number,
): { marks: string; firstCaret: number } {
  const emittedFrom = Math.min(Math.max(item.emittedStart, from), to);
  const emittedTo = Math.max(Math.min(item.emittedEnd, to), emittedFrom);
  const marks =
    '-'.repeat(columnAt(line, emittedFrom) - columnAt(line, from)) +
    '^'.repeat(columnAt(line, emittedTo) - columnAt(line, emittedFrom)) +
    '-'.repeat(columnAt(line, to) - columnAt(line, emittedTo));
  return { marks, firstCaret: marks.indexOf('^') };
}

function endsOnLine(item: OpenAnnotation, line: PlacedLine): boolean {
  return line.isLast || item.end < line.next;
}

/** The column of a source offset. An offset in or after the line break is at the end of the line. */
function columnAt(line: PlacedLine, offset: number): number {
  return line.columns[Math.min(offset, line.end) - line.start];
}
