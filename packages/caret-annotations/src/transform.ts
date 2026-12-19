import { splitLines } from './lines.ts';
import type { Annotation } from './types.ts';

/** A line of transformed text that differs from its source. */
export interface TransformedLine {
  /** The source offset where the line starts. */
  position: number;
  text: string;
}

/** A span of the source. */
export interface SourceSpan {
  sourceStart: number;
  sourceEnd: number;
}

export interface Transform {
  /** The parts of the source that are emitted, in order. */
  emitted: SourceSpan[];
  /** In the order of the transformed text. */
  changedLines: TransformedLine[];
}

/** A span of the source and the span of transformed text it becomes. */
interface MappedSpan extends SourceSpan {
  textStart: number;
  textEnd: number;
  /** Each code unit of the source becomes the one at the same place in the text. */
  isOneToOne: boolean;
}

/** A line of the transformed text, as text offsets. */
interface TextLine {
  start: number;
  end: number;
  /** The span of the line break that the line ends at. */
  lineBreakSpan: MappedSpan | undefined;
}

// Both leave out the characters of `\s` that are shown as a symbol. Dropping or adding one is a visible change.
const regExpTrailingBlanks = /(?<![^\S\r\n\v\f\u2028\u2029\ufeff])[^\S\r\n\v\f\u2028\u2029\ufeff]+$/;
const regExpTrailingBlanksAndLineBreaks =
  /(?<![^\S\r\v\f\u2028\u2029\ufeff]|\r(?=\n))(?:\r\n|[^\S\r\v\f\u2028\u2029\ufeff])+$/;

/** Works out which parts of its range an annotation emits, and which lines of its text differ from the source. */
export function readTransform(source: string, annotation: Annotation): Transform {
  const { range, text } = annotation;
  if (text === undefined) return { emitted: [{ sourceStart: range[0], sourceEnd: range[1] }], changedLines: [] };

  const spans = [...mappedSpans(annotation, text)];
  return { emitted: spans.filter(hasSource), changedLines: [...changedLines(source, text, spans)] };
}

/** Reads the map. Leaves out the spans that become nothing. */
function* mappedSpans(annotation: Annotation, text: string): Generator<MappedSpan> {
  const { range, map = [] } = annotation;
  let sourceStart = range[0];
  let textStart = 0;
  let isMarkedAsChanged = false;

  for (let i = 0; i < map.length; i += 2) {
    const sourceLength = map[i];
    const textLength = map[i + 1];
    if (!sourceLength && !textLength) {
      isMarkedAsChanged = true;
      continue;
    }
    const sourceEnd = sourceStart + sourceLength;
    const textEnd = textStart + textLength;
    const isOneToOne = sourceLength === textLength && !isMarkedAsChanged;
    if (textLength) yield { sourceStart, sourceEnd, textStart, textEnd, isOneToOne };
    sourceStart = sourceEnd;
    textStart = textEnd;
    isMarkedAsChanged = false;
  }

  // A map can leave out its last pair.
  if (textStart < text.length) {
    const isOneToOne = range[1] - sourceStart === text.length - textStart && !isMarkedAsChanged;
    yield { sourceStart, sourceEnd: range[1], textStart, textEnd: text.length, isOneToOne };
  }
}

function* changedLines(source: string, text: string, spans: MappedSpan[]): Generator<TransformedLine> {
  let first = 0;
  for (const line of textLines(source, text, spans)) {
    first = indexOfSpanAt(spans, line.start, first);

    let end = first;
    while (end < spans.length && spans[end].textStart < line.end) ++end;

    if (!isChanged(source, text, line, spans.slice(first, end))) continue;
    yield { position: sourceOffset(spans[first], line.start), text: text.slice(line.start, line.end) };
  }
}

/** Splits the transformed text at each line break that it shares with the source. */
function* textLines(source: string, text: string, spans: MappedSpan[]): Generator<TextLine> {
  let start = 0;
  let index = 0;
  for (const { end, next } of splitLines(text)) {
    if (end === next) break;
    index = indexOfSpanAt(spans, end, index);
    const lineBreakStart = sourceOffset(spans[index], end);
    index = indexOfSpanAt(spans, next - 1, index);
    const lineBreakSpan = spans[index];

    let isShared: boolean;
    if (next === text.length) {
      isShared = source.slice(lineBreakSpan.sourceStart, lineBreakSpan.sourceEnd).endsWith('\n');
    } else {
      index = indexOfSpanAt(spans, next, index);
      const nextStart = sourceOffset(spans[index], next);
      isShared = source.slice(lineBreakStart, nextStart).includes('\n') && hasLineBreak(source, lineBreakSpan);
    }
    if (!isShared) continue;
    yield { start, end, lineBreakSpan };
    start = next;
  }
  if (start < text.length) yield { start, end: text.length, lineBreakSpan: undefined };
}

/** Checks a line of transformed text against the source that its spans cover. */
function isChanged(source: string, text: string, line: TextLine, lineSpans: MappedSpan[]): boolean {
  const { start, end, lineBreakSpan } = line;
  if (!lineBreakSpan || lineBreakSpan.isOneToOne) {
    return text.slice(start, end) !== sourceOfLine(source, lineSpans, start, end);
  }

  const { sourceStart, sourceEnd, textStart } = lineBreakSpan;
  const ownStart = Math.min(Math.max(textStart, start), end);
  const ownText = text.slice(ownStart, end);
  const ownSource = source.slice(sourceStart, sourceEnd);
  // A difference in the spaces next to the line break isn't a change, but an added line break is.
  const shownText = ownText.replace(regExpTrailingBlanks, '');
  const shownSource = ownSource.replace(regExpTrailingBlanksAndLineBreaks, '');
  if (shownText !== shownSource && ownText !== ownSource.replace(/\r?\n$/, '')) return true;

  const spansBefore = lineSpans.filter((span) => span !== lineBreakSpan);
  const sourceBefore = sourceOfLine(source, spansBefore, start, ownStart);
  const isPartDropped = shownText !== '' && (spansBefore.findLast(hasSource)?.sourceEnd ?? sourceStart) < sourceStart;
  return isPartDropped || text.slice(start, ownStart) !== sourceBefore;
}

/** Returns the source from the first character that a part of the transformed text comes from to the last. */
function sourceOfLine(source: string, lineSpans: MappedSpan[], textStart: number, textEnd: number): string {
  const first = lineSpans.find(hasSource);
  const last = lineSpans.findLast(hasSource);
  if (!first || !last) return '';
  const end = last.isOneToOne ? last.sourceStart + Math.min(textEnd, last.textEnd) - last.textStart : last.sourceEnd;
  return source.slice(sourceOffset(first, textStart), end);
}

/**
 * Returns the source offset a text offset comes from.
 *
 * A span that isn't one to one can't be split, so every offset in it comes from its start.
 */
function sourceOffset(span: MappedSpan, textOffset: number): number {
  return span.sourceStart + (span.isOneToOne ? Math.max(textOffset - span.textStart, 0) : 0);
}

/** Returns the index of the span that holds a text offset, searching from an earlier index. */
function indexOfSpanAt(spans: MappedSpan[], textOffset: number, fromIndex: number): number {
  let index = fromIndex;
  while (spans[index].textEnd <= textOffset) ++index;
  return index;
}

function hasSource(span: MappedSpan): boolean {
  return span.sourceEnd > span.sourceStart;
}

function hasLineBreak(source: string, span: MappedSpan): boolean {
  return source.slice(span.sourceStart, span.sourceEnd).includes('\n');
}
