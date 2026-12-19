import type { Line } from './lines.ts';
import { splitLines } from './lines.ts';
import { maskLine } from './mask.ts';
import type { RenderedText, RenderSettings } from './render.ts';
import { formatRow, renderJoined, renderText } from './render.ts';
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
  /** The number of annotations under a source line before it's repeated, or 0 to never repeat it. */
  annotationsPerSourceLine: number;
  showMask: boolean;
  /** The width that lines are wrapped at, with both margins, or `Infinity` to never wrap. */
  lineWrappingWidth: number;
  /** The width of the margin for labels, on the right of the source lines. */
  labelMarginWidth: number;
  /** Returns the width of the margin for line numbers at a line, with the space after the number. */
  lineNumberMarginWidthAt: (lineIndex: number) => number;
}

/** A source line and the rows under it, as they're written. */
export interface AnnotatedLine {
  /** The line segments that the line is split into, or a single one when it isn't wrapped. */
  lineSegments: AnnotatedLineSegment[];
  /** Whether there are any marks, for an annotation or the mask. */
  hasMarks: boolean;
}

/** A line segment, with its prefix, and the rows under it. */
interface AnnotatedLineSegment {
  text: string;
  rows: string[];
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

/**
 * A piece of a source line, cut to fit the width, with what's needed to place rows under it.
 *
 * A line that isn't wrapped is a single line segment.
 */
interface LineSegment extends RenderedText {
  /** The line segment without the line break. */
  range: TextRange;
  /** The start of the next line segment, or of the next line after the last one. */
  nextStart: number;
  /** An annotation ends in this line segment when its end is at most this offset. */
  maxAnnotationEnd: number;
  /** Whether this is the last line segment of the last line. */
  endsSource: boolean;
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

    while (!nextAnnotation.done && (line.endsSource || nextAnnotation.value.range[0] < line.nextStart)) {
      openAnnotations.push(toOpenAnnotation(source, nextAnnotation.value));
      nextAnnotation = annotationReader.next();
    }

    const mask = settings.showMask ? maskLine(source.slice(...line.range), emittedOnLine(openAnnotations, line)) : [];
    const annotatedLineSegments: AnnotatedLineSegment[] = [];
    let hasMarks = false;

    for (const lineSegment of splitIntoLineSegments(source, line, rowWidth, settings)) {
      const text = formatRow(annotatedLineSegments.length ? '|' : '>', 0, lineSegment.text);
      const rows = [
        ...maskRow(mask, line, lineSegment),
        ...rowsUnder(openAnnotations, lineSegment, rowWidth, settings),
      ];
      annotatedLineSegments.push({ text, rows });
      hasMarks ||= rows.length > 0;
      openAnnotations = openAnnotations.filter(
        (openAnnotation) => startsAfter(openAnnotation, lineSegment) || !endsInLineSegment(openAnnotation, lineSegment),
      );
    }

    yield { lineSegments: annotatedLineSegments, hasMarks };
  }
}

/** Returns the number of columns a line's rows have after their prefix. */
function rowWidthOf(lineIndex: number, settings: AnnotateSettings): number {
  const { lineWrappingWidth, lineNumberMarginWidthAt } = settings;
  return Math.max(lineWrappingWidth - lineNumberMarginWidthAt(lineIndex) - prefixWidth, 1);
}

function renderLine(source: string, line: Line, settings: RenderSettings): LineSegment {
  const { range, nextLineStart } = line;
  return {
    ...renderText(source.slice(...range), 0, settings),
    range,
    nextStart: nextLineStart,
    maxAnnotationEnd: nextLineStart - 1,
    endsSource: nextLineStart === source.length,
  };
}

/** Splits a line into line segments that leave room for labels. */
function* splitIntoLineSegments(
  source: string,
  line: LineSegment,
  rowWidth: number,
  settings: AnnotateSettings,
): Generator<LineSegment> {
  const lineStart = line.range[0];
  const sourceText = source.slice(...line.range);
  const ranges = wrapText(sourceText, line, rowWidth - Math.max(settings.labelMarginWidth, continuationWidth));
  if (ranges.length === 1) {
    yield line;
    return;
  }

  for (const [start, end] of ranges) {
    const startColumn = line.columns[start];
    const startOffset = line.offsets[start];
    const isEnd = end === sourceText.length;
    yield {
      range: [lineStart + start, lineStart + end],
      nextStart: isEnd ? line.nextStart : lineStart + end,
      text: line.text.slice(startOffset, line.offsets[end]),
      columns: line.columns.slice(start, end + 1).map((column) => column - startColumn),
      offsets: line.offsets.slice(start, end + 1).map((offset) => offset - startOffset),
      maxAnnotationEnd: isEnd ? line.maxAnnotationEnd : lineStart + end,
      endsSource: isEnd && line.endsSource,
    };
  }
}

/** Writes the rows of each annotation on a line segment, with the line segment repeated between them. */
function* rowsUnder(
  openAnnotations: OpenAnnotation[],
  lineSegment: LineSegment,
  rowWidth: number,
  settings: AnnotateSettings,
): Generator<string> {
  const { annotationsPerSourceLine } = settings;
  let annotationCount = 0;
  for (const openAnnotation of openAnnotations) {
    if (startsAfter(openAnnotation, lineSegment)) continue;
    const rows = [...annotationRows(openAnnotation, lineSegment, rowWidth, settings)];
    if (!rows.length) continue;
    const isRepeatDue =
      annotationsPerSourceLine > 0 && annotationCount > 0 && annotationCount % annotationsPerSourceLine === 0;
    if (isRepeatDue) yield formatRow('^', 0, lineSegment.text);
    yield* rows;
    ++annotationCount;
  }
}

/** Returns for each code unit of a line whether an annotation emits it. */
function emittedOnLine(openAnnotations: OpenAnnotation[], line: LineSegment): boolean[] {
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

/** Writes the mask's row under a line segment, when there's anything to show. */
function* maskRow(mask: boolean[], line: LineSegment, lineSegment: LineSegment): Generator<string> {
  const [start, end] = lineSegment.range;
  const lineSegmentOffset = start - line.range[0];
  let marks = '';
  for (let i = 0; i < end - start; ++i) {
    marks += (mask[lineSegmentOffset + i] ? '-' : ' ').repeat(lineSegment.columns[i + 1] - lineSegment.columns[i]);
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
  openAnnotation: OpenAnnotation,
  lineSegment: LineSegment,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const [start, end] = openAnnotation.range;
  const [lineSegmentStart, lineSegmentEnd] = lineSegment.range;
  const isEmpty = start === end;
  const markedRange: TextRange = [Math.max(start, lineSegmentStart), Math.min(end, lineSegmentEnd)];
  if (!isEmpty && markedRange[0] >= markedRange[1]) return;

  const marks = isEmpty ? '^' : marksUnder(openAnnotation, lineSegment, markedRange);
  const column = columnAt(lineSegment, markedRange[0]);
  const endsHere = endsInLineSegment(openAnnotation, lineSegment);

  if (endsHere) {
    yield* labelAndAttributeRows(openAnnotation.annotation, marks, column, rowWidth, settings);
  } else {
    yield formatRow('#', column, `${marks} \\`);
  }

  // Without a caret to stand under, transformed text waits for the next line segment that has one.
  const firstCaret = marks.indexOf('^');
  if (firstCaret < 0 && !endsHere) return;
  const stopOffset = endsHere ? undefined : lineSegment.nextStart;
  yield* transformedTextRows(openAnnotation, stopOffset, column + Math.max(firstCaret, 0), rowWidth, settings);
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

  if ([shownLabels, ...shownAttributes].some(({ columns }) => labelColumn + columns[columns.length - 1] > rowWidth)) {
    yield formatRow('#', column, marks);
    for (const label of labels) yield* wrappedLabelRows(label, renderText(label, 0, settings), column, rowWidth);
    for (const [index, attribute] of attributes.entries()) {
      yield* wrappedLabelRows(attribute.join(': '), shownAttributes[index], column, rowWidth);
    }
    return;
  }

  yield formatRow('#', column, `${marks} ${shownLabels.text}`);
  for (const { text } of shownAttributes) yield formatRow('#', labelColumn, text);
}

/** Writes a label or an attribute, with a `\` at the end of each row that continues. */
function* wrappedLabelRows(text: string, rendered: RenderedText, column: number, rowWidth: number): Generator<string> {
  const { columns, offsets } = rendered;
  for (const [start, end] of wrapLabel(text, columns, rowWidth - column, labelIndent)) {
    const shownText = rendered.text.slice(offsets[start], offsets[end]);
    yield formatRow('#', start ? column + labelIndent : column, end < text.length ? `${shownText}\\` : shownText);
  }
}

/**
 * Writes the transformed lines that aren't written yet and start before `stopOffset` in the source.
 *
 * Without a `stopOffset`, it writes all that are left.
 */
function* transformedTextRows(
  openAnnotation: OpenAnnotation,
  stopOffset: number | undefined,
  column: number,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const { transformedLines } = openAnnotation;
  while (openAnnotation.writtenTransformedLineCount < transformedLines.length) {
    const { sourceStart, text } = transformedLines[openAnnotation.writtenTransformedLineCount];
    if (stopOffset !== undefined && sourceStart >= stopOffset) return;
    const rendered = renderText(text, column, settings);
    for (const [start, end] of wrapText(text, rendered, rowWidth - column)) {
      yield formatRow('=', column, rendered.text.slice(rendered.offsets[start], rendered.offsets[end]));
    }
    ++openAnnotation.writtenTransformedLineCount;
  }
}

/** Returns the marks under a line segment. */
function marksUnder(openAnnotation: OpenAnnotation, lineSegment: LineSegment, markedRange: TextRange): string {
  const { emittedRanges } = openAnnotation;
  const [start, end] = markedRange;
  while (
    openAnnotation.passedRangeCount < emittedRanges.length &&
    emittedRanges[openAnnotation.passedRangeCount][1] <= start
  ) {
    ++openAnnotation.passedRangeCount;
  }

  let caretStart = end;
  let caretEnd = end;
  for (let i = openAnnotation.passedRangeCount; i < emittedRanges.length && emittedRanges[i][0] < end; ++i) {
    if (i === openAnnotation.passedRangeCount) caretStart = Math.max(emittedRanges[i][0], start);
    caretEnd = Math.min(emittedRanges[i][1], end);
  }

  return (
    '-'.repeat(columnAt(lineSegment, caretStart) - columnAt(lineSegment, start)) +
    '^'.repeat(columnAt(lineSegment, caretEnd) - columnAt(lineSegment, caretStart)) +
    '-'.repeat(columnAt(lineSegment, end) - columnAt(lineSegment, caretEnd))
  );
}

function endsInLineSegment(openAnnotation: OpenAnnotation, lineSegment: LineSegment): boolean {
  return lineSegment.endsSource || openAnnotation.range[1] <= lineSegment.maxAnnotationEnd;
}

function startsAfter(openAnnotation: OpenAnnotation, lineSegment: LineSegment): boolean {
  return !lineSegment.endsSource && openAnnotation.range[0] >= lineSegment.nextStart;
}

/**
 * Returns the column of a source offset.
 *
 * An offset in or after the line break is at the end of the line segment.
 */
function columnAt(lineSegment: LineSegment, offset: number): number {
  const [start, end] = lineSegment.range;
  return lineSegment.columns[Math.min(offset, end) - start];
}
