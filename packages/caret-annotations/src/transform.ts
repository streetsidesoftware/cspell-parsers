import { splitLines } from './lines.ts';
import type { Annotation, TextRange } from './types.ts';

/** A line of transformed text that differs from its source. */
export interface TransformedLine {
  /** The source offset where the line starts. */
  sourceStart: number;
  text: string;
}

export interface Transform {
  /** The parts of the source that are emitted, in order. */
  emittedRanges: TextRange[];
  /** The lines of the transformed text that differ from their source, in order. */
  transformedLines: TransformedLine[];
}

/** A span of the source and the span of transformed text it becomes. */
interface MappedSpan {
  sourceRange: TextRange;
  textRange: TextRange;
  /** Each code unit of the source becomes the one at the same place in the text. */
  isOneToOne: boolean;
}

/** Works out which parts of its range an annotation emits, and which lines of its text differ from the source. */
export function readTransform(source: string, annotation: Annotation): Transform {
  const { range, text } = annotation;
  if (text === undefined) return { emittedRanges: [range], transformedLines: [] };

  const spans = [...mappedSpans(annotation, text)];
  return {
    emittedRanges: spans.filter(hasSource).map((span) => span.sourceRange),
    transformedLines: [...transformedLines(source, text, spans)],
  };
}

/**
 * Reads the map.
 *
 * Leaves out the spans that become nothing.
 */
function* mappedSpans(annotation: Annotation, text: string): Generator<MappedSpan> {
  const { range, map = [] } = annotation;
  let sourceRange: TextRange = [range[0], range[0]];
  let textRange: TextRange = [0, 0];
  let isMarkedAsTransformed = false;

  for (let i = 0; i < map.length; i += 2) {
    const sourceLength = map[i];
    const textLength = map[i + 1];
    if (!sourceLength && !textLength) {
      isMarkedAsTransformed = true;
      continue;
    }
    sourceRange = [sourceRange[1], sourceRange[1] + sourceLength];
    textRange = [textRange[1], textRange[1] + textLength];
    const isOneToOne = sourceLength === textLength && !isMarkedAsTransformed;
    if (textLength) yield { sourceRange, textRange, isOneToOne };
    isMarkedAsTransformed = false;
  }

  // A map can leave out its last pair.
  if (textRange[1] < text.length) {
    sourceRange = [sourceRange[1], range[1]];
    textRange = [textRange[1], text.length];
    const isOneToOne = lengthOf(sourceRange) === lengthOf(textRange) && !isMarkedAsTransformed;
    yield { sourceRange, textRange, isOneToOne };
  }
}

function* transformedLines(source: string, text: string, spans: MappedSpan[]): Generator<TransformedLine> {
  let firstIndex = 0;
  for (const lineRange of transformedLineRanges(source, text, spans)) {
    const [lineStart, lineEnd] = lineRange;
    firstIndex = indexOfSpanAt(spans, lineStart, firstIndex);

    let stopIndex = firstIndex;
    while (stopIndex < spans.length && spans[stopIndex].textRange[0] < lineEnd) ++stopIndex;

    const lineText = text.slice(...lineRange);
    if (lineText === sourceOfLine(source, spans.slice(firstIndex, stopIndex), lineRange)) continue;
    yield { sourceStart: sourceOffset(spans[firstIndex], lineStart), text: lineText };
  }
}

/** Splits the transformed text at each line break that it shares with the source. */
function* transformedLineRanges(source: string, text: string, spans: MappedSpan[]): Generator<TextRange> {
  let start = 0;
  let spanIndex = 0;
  for (const { range, nextLineStart } of splitLines(text)) {
    const end = range[1];
    if (end === nextLineStart) break;
    spanIndex = indexOfSpanAt(spans, end, spanIndex);
    const lineBreakStart = sourceOffset(spans[spanIndex], end);
    spanIndex = indexOfSpanAt(spans, nextLineStart - 1, spanIndex);
    const lineBreakSpan = spans[spanIndex];

    let isShared: boolean;
    if (nextLineStart === text.length) {
      isShared = source.slice(...lineBreakSpan.sourceRange).endsWith('\n');
    } else {
      spanIndex = indexOfSpanAt(spans, nextLineStart, spanIndex);
      const nextLineSourceStart = sourceOffset(spans[spanIndex], nextLineStart);
      isShared =
        source.slice(lineBreakStart, nextLineSourceStart).includes('\n') && hasLineBreak(source, lineBreakSpan);
    }
    if (!isShared) continue;
    yield [start, end];
    start = nextLineStart;
  }
  if (start < text.length) yield [start, text.length];
}

/** Returns the source from the first character that a part of the transformed text comes from to the last. */
function sourceOfLine(source: string, lineSpans: MappedSpan[], lineRange: TextRange): string {
  const first = lineSpans.find(hasSource);
  const last = lineSpans.findLast(hasSource);
  if (!first || !last) return '';
  const [lineStart, lineEnd] = lineRange;
  const end = last.isOneToOne
    ? last.sourceRange[0] + Math.min(lineEnd, last.textRange[1]) - last.textRange[0]
    : last.sourceRange[1];
  return source.slice(sourceOffset(first, lineStart), end);
}

/**
 * Returns the source offset a text offset comes from.
 *
 * A span that isn't one to one can't be split, so every offset in it comes from its start.
 */
function sourceOffset(span: MappedSpan, textOffset: number): number {
  return span.sourceRange[0] + (span.isOneToOne ? Math.max(textOffset - span.textRange[0], 0) : 0);
}

/** Returns the index of the span that holds a text offset, searching from an earlier index. */
function indexOfSpanAt(spans: MappedSpan[], textOffset: number, fromIndex: number): number {
  let index = fromIndex;
  while (spans[index].textRange[1] <= textOffset) ++index;
  return index;
}

function hasSource(span: MappedSpan): boolean {
  return lengthOf(span.sourceRange) > 0;
}

function hasLineBreak(source: string, span: MappedSpan): boolean {
  return source.slice(...span.sourceRange).includes('\n');
}

function lengthOf(range: TextRange): number {
  const [start, end] = range;
  return end - start;
}
