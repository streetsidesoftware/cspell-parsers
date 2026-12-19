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

/** How far the rows that continue a label are indented. */
const labelIndent = 2;

/** The width of the ` \` that follows the marks of an annotation that continues. */
const continuationWidth = 2;

export interface AnnotateSettings extends RenderSettings {
  /** The number of annotations after which the source line is repeated, or 0 for never. */
  repeatAfter: number;
  mask: boolean;
  /** The number of columns that a row may take, or 0 to never wrap. */
  screenWidth: number;
  /** The number of columns of `screenWidth` that a source line leaves free for labels. */
  labelWidth: number;
  /** Returns the width of the margin that a line's rows will get. */
  marginWidth: (lineIndex: number) => number;
}

/** A source line and the rows under it, as they're written. */
export interface AnnotatedLine {
  /** The source line, or its first part when it's wrapped. */
  sourceLine: string;
  /** What's written under `sourceLine`. When the line is wrapped, its other parts are among the rows. */
  rows: string[];
  /** Whether there are any marks, for an annotation or the mask. */
  hasMarks: boolean;
}

/** An annotation that still has rows to write. */
interface OpenAnnotation extends Transform {
  annotation: Annotation;
  /** The annotation's range, without any line breaks it ends with. */
  range: TextRange;
  /** How many of `emittedRanges` end before the text being marked. */
  passedRangeCount: number;
  /** How many of `transformedLines` are written already. */
  writtenTransformedLineCount: number;
}

/** A source line, or a part of a wrapped one, with what's needed to place rows under it. */
interface RenderedLine extends Line {
  /** The start of the next line, or of the next part of the same line. */
  nextLineStart: number;
  /** The text as it's shown. */
  text: string;
  /** The column of each code unit of the line, and of its end. */
  columns: number[];
  /** The last offset where an annotation can end on this line. */
  lastAnnotationEnd: number;
  isLastLine: boolean;
}

/**
 * Writes each source line and the rows under it.
 *
 * Reads the annotations as it goes, one past those that start on the line it returns.
 */
export function* annotateLines(
  source: string,
  annotations: Iterable<Annotation>,
  settings: AnnotateSettings,
): Generator<AnnotatedLine> {
  const annotationReader = annotations[Symbol.iterator]();
  let nextAnnotation = annotationReader.next();
  let openAnnotations: OpenAnnotation[] = [];
  let lineIndex = 0;

  for (const sourceLine of splitLines(source)) {
    const rowWidth = rowWidthOf(lineIndex, settings);
    ++lineIndex;
    const line = renderLine(source, sourceLine, settings);

    while (!nextAnnotation.done && (line.isLastLine || nextAnnotation.value.range[0] < line.nextLineStart)) {
      openAnnotations.push(toOpenAnnotation(source, nextAnnotation.value));
      nextAnnotation = annotationReader.next();
    }

    const mask = settings.mask ? maskLine(source.slice(...line.range), emittedOnLine(openAnnotations, line)) : [];
    const parts = [...lineParts(source, line, rowWidth, settings)];
    const rows: string[] = [];
    let hasMarks = false;

    for (const part of parts) {
      if (part !== parts[0]) rows.push(formatRow('|', 0, part.text));
      const rowCount = rows.length;
      for (const row of maskRow(mask, line, part)) rows.push(row);
      for (const row of rowsUnder(openAnnotations, part, rowWidth, settings)) rows.push(row);
      hasMarks ||= rows.length > rowCount;
      openAnnotations = openAnnotations.filter((opened) => startsAfter(opened, part) || !endsOnLine(opened, part));
    }

    yield { sourceLine: formatRow('>', 0, parts[0].text), rows, hasMarks };
  }
}

/** Returns the number of columns a line's rows have after their prefix, or 0 for no limit. */
function rowWidthOf(lineIndex: number, settings: AnnotateSettings): number {
  const { screenWidth, marginWidth } = settings;
  return screenWidth && Math.max(screenWidth - marginWidth(lineIndex) - prefixWidth, 1);
}

function renderLine(source: string, line: Line, settings: RenderSettings): RenderedLine {
  const { range, nextLineStart } = line;
  const { text, columns } = renderText(source.slice(...range), 0, settings);
  return {
    range,
    nextLineStart,
    text,
    columns,
    lastAnnotationEnd: nextLineStart - 1,
    isLastLine: nextLineStart === source.length,
  };
}

/** Splits a line into parts that leave room for labels. */
function* lineParts(
  source: string,
  line: RenderedLine,
  rowWidth: number,
  settings: AnnotateSettings,
): Generator<RenderedLine> {
  if (!rowWidth) {
    yield line;
    return;
  }

  const lineStart = line.range[0];
  const sourceText = source.slice(...line.range);
  const parts = wrapText(sourceText, line, rowWidth - Math.max(settings.labelWidth, continuationWidth));
  if (parts.length === 1) {
    yield line;
    return;
  }

  for (const [start, end] of parts) {
    const startColumn = line.columns[start];
    const { text, columns } = renderText(sourceText.slice(start, end), startColumn, settings);
    const isEnd = end === sourceText.length;
    yield {
      range: [lineStart + start, lineStart + end],
      nextLineStart: isEnd ? line.nextLineStart : lineStart + end,
      text,
      columns: columns.map((column) => column - startColumn),
      lastAnnotationEnd: isEnd ? line.lastAnnotationEnd : lineStart + end,
      isLastLine: isEnd && line.isLastLine,
    };
  }
}

/** Writes the rows of each annotation on a line, with the line repeated between them. */
function* rowsUnder(
  openAnnotations: OpenAnnotation[],
  line: RenderedLine,
  rowWidth: number,
  settings: AnnotateSettings,
): Generator<string> {
  const { repeatAfter } = settings;
  let annotationCount = 0;
  for (const opened of openAnnotations) {
    if (startsAfter(opened, line)) continue;
    const rows = [...annotationRows(opened, line, rowWidth, settings)];
    if (!rows.length) continue;
    const isRepeatDue = repeatAfter > 0 && annotationCount > 0 && annotationCount % repeatAfter === 0;
    if (isRepeatDue) yield formatRow('^', 0, line.text);
    yield* rows;
    ++annotationCount;
  }
}

/** Returns for each code unit of a line whether an annotation emits it. */
function emittedOnLine(openAnnotations: OpenAnnotation[], line: RenderedLine): boolean[] {
  const [lineStart, lineEnd] = line.range;
  const isEmitted = new Array<boolean>(lineEnd - lineStart).fill(false);
  for (const { emittedRanges, passedRangeCount } of openAnnotations) {
    for (let i = passedRangeCount; i < emittedRanges.length && emittedRanges[i][0] < lineEnd; ++i) {
      const [start, end] = emittedRanges[i];
      isEmitted.fill(true, Math.max(start - lineStart, 0), Math.max(end - lineStart, 0));
    }
  }
  return isEmitted;
}

/** Writes the row for a part of a line's mask, when there's anything to show. */
function* maskRow(mask: boolean[], line: RenderedLine, part: RenderedLine): Generator<string> {
  const [start, end] = part.range;
  const partStart = start - line.range[0];
  let marks = '';
  for (let i = 0; i < end - start; ++i) {
    marks += (mask[partStart + i] ? '-' : ' ').repeat(part.columns[i + 1] - part.columns[i]);
  }
  if (marks.trim()) yield formatRow('#', 0, marks);
}

function toOpenAnnotation(source: string, annotation: Annotation): OpenAnnotation {
  const [start, rangeEnd] = annotation.range;
  let end = rangeEnd;
  if (end > start && source[end - 1] === '\r' && source[end] === '\n') --end;
  while (end > start && source[end - 1] === '\n') {
    --end;
    if (end > start && source[end - 1] === '\r') --end;
  }
  const transform = readTransform(source, annotation);
  return { annotation, range: [start, end], ...transform, passedRangeCount: 0, writtenTransformedLineCount: 0 };
}

function* annotationRows(
  opened: OpenAnnotation,
  line: RenderedLine,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const [start, end] = opened.range;
  const [lineStart, lineEnd] = line.range;
  const isEmpty = start === end;
  const markedRange: TextRange = [Math.max(start, lineStart), Math.min(end, lineEnd)];
  if (!isEmpty && markedRange[0] >= markedRange[1]) return;

  const marks = isEmpty ? '^' : marksUnder(opened, line, markedRange);
  const column = columnAt(line, markedRange[0]);
  const endsHere = endsOnLine(opened, line);

  if (endsHere) {
    yield* labelAndAttributeRows(opened.annotation, marks, column, rowWidth, settings);
  } else {
    yield formatRow('#', column, `${marks} \\`);
  }

  // Without a caret to stand under, transformed text waits for the next line that has one.
  const firstCaret = marks.indexOf('^');
  if (firstCaret < 0 && !endsHere) return;
  const stopOffset = endsHere ? undefined : line.nextLineStart;
  yield* transformRows(opened, stopOffset, column + Math.max(firstCaret, 0), rowWidth, settings);
}

/** Writes the labels and attributes next to the marks, or below them when they don't all fit. */
function* labelAndAttributeRows(
  annotation: Annotation,
  marks: string,
  column: number,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const { labels } = annotation;
  const attributes = Object.entries(annotation.attributes ?? {});
  const labelColumn = column + marks.length + 1;
  const shownLabels = renderJoined(labels, ' ', settings);
  const shownAttributes = attributes.map((attribute) => renderJoined(attribute, ': ', settings));

  if (rowWidth && [shownLabels, ...shownAttributes].some(({ width }) => labelColumn + width > rowWidth)) {
    const texts = [...labels, ...attributes.map((attribute) => attribute.join(': '))];
    yield formatRow('#', column, marks);
    for (const text of texts) yield* wrappedLabelRows(text, column, rowWidth, settings);
    return;
  }

  yield formatRow('#', column, `${marks} ${shownLabels.text}`);
  for (const { text } of shownAttributes) yield formatRow('#', labelColumn, text);
}

/** Renders each text on its own, then joins them. */
function renderJoined(texts: readonly string[], separator: string, settings: RenderSettings) {
  const shownTexts: string[] = [];
  let width = separator.length * Math.max(texts.length - 1, 0);
  for (const text of texts) {
    const rendered = renderText(text, 0, settings);
    shownTexts.push(rendered.text);
    width += rendered.columns[text.length];
  }
  return { text: shownTexts.join(separator), width };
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
    const shownText = renderText(text.slice(start, end), columns[start], settings).text;
    yield formatRow('#', start ? column + labelIndent : column, end < text.length ? `${shownText}\\` : shownText);
  }
}

/**
 * Writes the transformed lines that aren't written yet and start before `stopOffset` in the source.
 *
 * Without a `stopOffset`, it writes all that are left.
 */
function* transformRows(
  opened: OpenAnnotation,
  stopOffset: number | undefined,
  column: number,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const { transformedLines } = opened;
  while (opened.writtenTransformedLineCount < transformedLines.length) {
    const { sourceStart, text } = transformedLines[opened.writtenTransformedLineCount];
    if (stopOffset !== undefined && sourceStart >= stopOffset) return;
    const rendered = renderText(text, column, settings);
    const parts = rowWidth ? wrapText(text, rendered, rowWidth - column) : [[0, text.length]];
    for (const [start, end] of parts) {
      yield formatRow('=', column, renderText(text.slice(start, end), rendered.columns[start], settings).text);
    }
    ++opened.writtenTransformedLineCount;
  }
}

/** Returns the marks under a part of a line. */
function marksUnder(opened: OpenAnnotation, line: RenderedLine, markedRange: TextRange): string {
  const { emittedRanges } = opened;
  const [start, end] = markedRange;
  while (opened.passedRangeCount < emittedRanges.length && emittedRanges[opened.passedRangeCount][1] <= start) {
    ++opened.passedRangeCount;
  }

  let caretStart = end;
  let caretEnd = end;
  for (let i = opened.passedRangeCount; i < emittedRanges.length && emittedRanges[i][0] < end; ++i) {
    if (i === opened.passedRangeCount) caretStart = Math.max(emittedRanges[i][0], start);
    caretEnd = Math.min(emittedRanges[i][1], end);
  }

  return (
    '-'.repeat(columnAt(line, caretStart) - columnAt(line, start)) +
    '^'.repeat(columnAt(line, caretEnd) - columnAt(line, caretStart)) +
    '-'.repeat(columnAt(line, end) - columnAt(line, caretEnd))
  );
}

function endsOnLine(opened: OpenAnnotation, line: RenderedLine): boolean {
  return line.isLastLine || opened.range[1] <= line.lastAnnotationEnd;
}

function startsAfter(opened: OpenAnnotation, line: RenderedLine): boolean {
  return !line.isLastLine && opened.range[0] >= line.nextLineStart;
}

/**
 * Returns the column of a source offset.
 *
 * An offset in or after the line break is at the end of the line.
 */
function columnAt(line: RenderedLine, offset: number): number {
  const [start, end] = line.range;
  return line.columns[Math.min(offset, end) - start];
}
