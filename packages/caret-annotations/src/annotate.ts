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
  /** The number of annotations under a source line before it's repeated, or 0 to never repeat it. */
  annotationsPerSourceLine: number;
  showMask: boolean;
  /** The width that lines are wrapped at, with both margins, or 0 to never wrap. */
  lineWrappingWidth: number;
  /** The width of the margin for labels, on the right of the source lines. */
  labelMarginWidth: number;
  /** Returns the width of the margin for line numbers at a line, with the space after the number. */
  lineNumberMarginWidthAt: (lineIndex: number) => number;
}

/** A source line and the rows under it, as they're written. */
export interface AnnotatedLine {
  /** The parts the line is split into. A line that isn't wrapped is a single part. */
  parts: AnnotatedPart[];
  /** Whether there are any marks, for an annotation or the mask. */
  hasMarks: boolean;
}

/** A part of a source line, with its prefix, and the rows under it. */
interface AnnotatedPart {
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
 * A part of a source line, with what's needed to place rows under it.
 *
 * A line that isn't wrapped is a single part.
 */
interface LinePart {
  /** The part without the line break. */
  range: TextRange;
  /** The start of the next part, or of the next line after the last part. */
  nextStart: number;
  /** The text as it's shown. */
  text: string;
  /** The column of each code unit of the part, and of its end. */
  columns: number[];
  /** An annotation ends in this part when its end is at most this offset. */
  maxAnnotationEnd: number;
  /** Whether this is the last part of the last line. */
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
    const annotatedParts: AnnotatedPart[] = [];
    let hasMarks = false;

    for (const part of lineParts(source, line, rowWidth, settings)) {
      const text = formatRow(annotatedParts.length ? '|' : '>', 0, part.text);
      const rows = [...maskRow(mask, line, part), ...rowsUnder(openAnnotations, part, rowWidth, settings)];
      annotatedParts.push({ text, rows });
      hasMarks ||= rows.length > 0;
      openAnnotations = openAnnotations.filter(
        (openAnnotation) => startsAfter(openAnnotation, part) || !endsInPart(openAnnotation, part),
      );
    }

    yield { parts: annotatedParts, hasMarks };
  }
}

/** Returns the number of columns a line's rows have after their prefix, or 0 for no limit. */
function rowWidthOf(lineIndex: number, settings: AnnotateSettings): number {
  const { lineWrappingWidth, lineNumberMarginWidthAt } = settings;
  return lineWrappingWidth && Math.max(lineWrappingWidth - lineNumberMarginWidthAt(lineIndex) - prefixWidth, 1);
}

function renderLine(source: string, line: Line, settings: RenderSettings): LinePart {
  const { range, nextLineStart } = line;
  const { text, columns } = renderText(source.slice(...range), 0, settings);
  return {
    range,
    nextStart: nextLineStart,
    text,
    columns,
    maxAnnotationEnd: nextLineStart - 1,
    endsSource: nextLineStart === source.length,
  };
}

/** Splits a line into parts that leave room for labels. */
function* lineParts(source: string, line: LinePart, rowWidth: number, settings: AnnotateSettings): Generator<LinePart> {
  if (!rowWidth) {
    yield line;
    return;
  }

  const lineStart = line.range[0];
  const sourceText = source.slice(...line.range);
  const parts = wrapText(sourceText, line, rowWidth - Math.max(settings.labelMarginWidth, continuationWidth));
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
      nextStart: isEnd ? line.nextStart : lineStart + end,
      text,
      columns: columns.map((column) => column - startColumn),
      maxAnnotationEnd: isEnd ? line.maxAnnotationEnd : lineStart + end,
      endsSource: isEnd && line.endsSource,
    };
  }
}

/** Writes the rows of each annotation on a part, with the part repeated between them. */
function* rowsUnder(
  openAnnotations: OpenAnnotation[],
  part: LinePart,
  rowWidth: number,
  settings: AnnotateSettings,
): Generator<string> {
  const { annotationsPerSourceLine } = settings;
  let annotationCount = 0;
  for (const openAnnotation of openAnnotations) {
    if (startsAfter(openAnnotation, part)) continue;
    const rows = [...annotationRows(openAnnotation, part, rowWidth, settings)];
    if (!rows.length) continue;
    const isRepeatDue =
      annotationsPerSourceLine > 0 && annotationCount > 0 && annotationCount % annotationsPerSourceLine === 0;
    if (isRepeatDue) yield formatRow('^', 0, part.text);
    yield* rows;
    ++annotationCount;
  }
}

/** Returns for each code unit of a line whether an annotation emits it. */
function emittedOnLine(openAnnotations: OpenAnnotation[], line: LinePart): boolean[] {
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
function* maskRow(mask: boolean[], line: LinePart, part: LinePart): Generator<string> {
  const [start, end] = part.range;
  const partOffset = start - line.range[0];
  let marks = '';
  for (let i = 0; i < end - start; ++i) {
    marks += (mask[partOffset + i] ? '-' : ' ').repeat(part.columns[i + 1] - part.columns[i]);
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
  part: LinePart,
  rowWidth: number,
  settings: RenderSettings,
): Generator<string> {
  const [start, end] = openAnnotation.range;
  const [partStart, partEnd] = part.range;
  const isEmpty = start === end;
  const markedRange: TextRange = [Math.max(start, partStart), Math.min(end, partEnd)];
  if (!isEmpty && markedRange[0] >= markedRange[1]) return;

  const marks = isEmpty ? '^' : marksUnder(openAnnotation, part, markedRange);
  const column = columnAt(part, markedRange[0]);
  const endsHere = endsInPart(openAnnotation, part);

  if (endsHere) {
    yield* labelAndAttributeRows(openAnnotation.annotation, marks, column, rowWidth, settings);
  } else {
    yield formatRow('#', column, `${marks} \\`);
  }

  // Without a caret to stand under, transformed text waits for the next part that has one.
  const firstCaret = marks.indexOf('^');
  if (firstCaret < 0 && !endsHere) return;
  const stopOffset = endsHere ? undefined : part.nextStart;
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
    const parts = rowWidth ? wrapText(text, rendered, rowWidth - column) : [[0, text.length]];
    for (const [start, end] of parts) {
      yield formatRow('=', column, renderText(text.slice(start, end), rendered.columns[start], settings).text);
    }
    ++openAnnotation.writtenTransformedLineCount;
  }
}

/** Returns the marks under a part of a line. */
function marksUnder(openAnnotation: OpenAnnotation, part: LinePart, markedRange: TextRange): string {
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
    '-'.repeat(columnAt(part, caretStart) - columnAt(part, start)) +
    '^'.repeat(columnAt(part, caretEnd) - columnAt(part, caretStart)) +
    '-'.repeat(columnAt(part, end) - columnAt(part, caretEnd))
  );
}

function endsInPart(openAnnotation: OpenAnnotation, part: LinePart): boolean {
  return part.endsSource || openAnnotation.range[1] <= part.maxAnnotationEnd;
}

function startsAfter(openAnnotation: OpenAnnotation, part: LinePart): boolean {
  return !part.endsSource && openAnnotation.range[0] >= part.nextStart;
}

/**
 * Returns the column of a source offset.
 *
 * An offset in or after the line break is at the end of the part.
 */
function columnAt(part: LinePart, offset: number): number {
  const [start, end] = part.range;
  return part.columns[Math.min(offset, end) - start];
}
