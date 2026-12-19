import { splitLines } from './lines.ts';
import type { Annotation, TextRange } from './types.ts';

/** A line of transformed text that differs from its source. */
export interface TransformedLine {
  /** The source offset where the line starts. */
  position: number;
  text: string;
}

export interface Transform {
  /** The parts of the source that are emitted, in order. */
  emitted: TextRange[];
  /** In the order of the transformed text. */
  changedLines: TransformedLine[];
}

/** A span of the source and the span of transformed text it becomes. */
interface MappedSpan {
  source: TextRange;
  text: TextRange;
  /** Each code unit of the source becomes the one at the same place in the text. */
  isOneToOne: boolean;
}

/** Works out which parts of its range an annotation emits, and which lines of its text differ from the source. */
export function readTransform(source: string, annotation: Annotation): Transform {
  const { range, text } = annotation;
  if (text === undefined) return { emitted: [range], changedLines: [] };

  const spans = [...mappedSpans(annotation, text)];
  return {
    emitted: spans.filter(hasSource).map((span) => span.source),
    changedLines: [...changedLines(source, text, spans)],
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
  let isMarkedAsChanged = false;

  for (let i = 0; i < map.length; i += 2) {
    const sourceLength = map[i];
    const textLength = map[i + 1];
    if (!sourceLength && !textLength) {
      isMarkedAsChanged = true;
      continue;
    }
    sourceRange = [sourceRange[1], sourceRange[1] + sourceLength];
    textRange = [textRange[1], textRange[1] + textLength];
    const isOneToOne = sourceLength === textLength && !isMarkedAsChanged;
    if (textLength) yield { source: sourceRange, text: textRange, isOneToOne };
    isMarkedAsChanged = false;
  }

  // A map can leave out its last pair.
  if (textRange[1] < text.length) {
    sourceRange = [sourceRange[1], range[1]];
    textRange = [textRange[1], text.length];
    const isOneToOne = lengthOf(sourceRange) === lengthOf(textRange) && !isMarkedAsChanged;
    yield { source: sourceRange, text: textRange, isOneToOne };
  }
}

function* changedLines(source: string, text: string, spans: MappedSpan[]): Generator<TransformedLine> {
  let first = 0;
  for (const line of textLines(source, text, spans)) {
    const [lineStart, lineEnd] = line;
    first = indexOfSpanAt(spans, lineStart, first);

    let end = first;
    while (end < spans.length && spans[end].text[0] < lineEnd) ++end;

    const lineText = text.slice(...line);
    if (lineText === sourceOfLine(source, spans.slice(first, end), line)) continue;
    yield { position: sourceOffset(spans[first], lineStart), text: lineText };
  }
}

/** Splits the transformed text at each line break that it shares with the source. */
function* textLines(source: string, text: string, spans: MappedSpan[]): Generator<TextRange> {
  let start = 0;
  let index = 0;
  for (const { range, next } of splitLines(text)) {
    const end = range[1];
    if (end === next) break;
    index = indexOfSpanAt(spans, end, index);
    const lineBreakStart = sourceOffset(spans[index], end);
    index = indexOfSpanAt(spans, next - 1, index);
    const lineBreakSpan = spans[index];

    let isShared: boolean;
    if (next === text.length) {
      isShared = source.slice(...lineBreakSpan.source).endsWith('\n');
    } else {
      index = indexOfSpanAt(spans, next, index);
      const nextStart = sourceOffset(spans[index], next);
      isShared = source.slice(lineBreakStart, nextStart).includes('\n') && hasLineBreak(source, lineBreakSpan);
    }
    if (!isShared) continue;
    yield [start, end];
    start = next;
  }
  if (start < text.length) yield [start, text.length];
}

/** Returns the source from the first character that a part of the transformed text comes from to the last. */
function sourceOfLine(source: string, lineSpans: MappedSpan[], line: TextRange): string {
  const first = lineSpans.find(hasSource);
  const last = lineSpans.findLast(hasSource);
  if (!first || !last) return '';
  const [lineStart, lineEnd] = line;
  const end = last.isOneToOne ? last.source[0] + Math.min(lineEnd, last.text[1]) - last.text[0] : last.source[1];
  return source.slice(sourceOffset(first, lineStart), end);
}

/**
 * Returns the source offset a text offset comes from.
 *
 * A span that isn't one to one can't be split, so every offset in it comes from its start.
 */
function sourceOffset(span: MappedSpan, textOffset: number): number {
  return span.source[0] + (span.isOneToOne ? Math.max(textOffset - span.text[0], 0) : 0);
}

/** Returns the index of the span that holds a text offset, searching from an earlier index. */
function indexOfSpanAt(spans: MappedSpan[], textOffset: number, fromIndex: number): number {
  let index = fromIndex;
  while (spans[index].text[1] <= textOffset) ++index;
  return index;
}

function hasSource(span: MappedSpan): boolean {
  return lengthOf(span.source) > 0;
}

function hasLineBreak(source: string, span: MappedSpan): boolean {
  return source.slice(...span.source).includes('\n');
}

function lengthOf(range: TextRange): number {
  const [start, end] = range;
  return end - start;
}
