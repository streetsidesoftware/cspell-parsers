import { splitLines } from './lines.ts';
import type { Annotation } from './types.ts';

/** A line of transformed text that differs from its source. */
export interface TransformedLine {
  /** The source offset where the line starts. */
  position: number;
  text: string;
}

export interface Transform {
  /**
   * The source offset of the first emitted character.
   *
   * When nothing is emitted, it's the end of the range.
   */
  emittedStart: number;
  /** The source offset after the last emitted character. */
  emittedEnd: number;
  /** In the order of the transformed text. */
  changedLines: TransformedLine[];
}

/** A span of the source and the span of transformed text it becomes. */
interface MappedSpan {
  sourceStart: number;
  sourceEnd: number;
  textStart: number;
  textEnd: number;
  /** Each code unit of the source becomes the one at the same place in the text. */
  isOneToOne: boolean;
}

/** Works out which part of its range an annotation emits, and which lines of its text differ from the source. */
export function readTransform(source: string, annotation: Annotation): Transform {
  const { range, text } = annotation;
  const [start, end] = range;
  if (text === undefined) return { emittedStart: start, emittedEnd: end, changedLines: [] };

  const spans = [...emittedSpans(annotation, text)];
  const fromSource = spans.filter(hasSource);
  return {
    emittedStart: fromSource[0]?.sourceStart ?? end,
    emittedEnd: fromSource.at(-1)?.sourceEnd ?? end,
    changedLines: [...changedLines(source, text, spans)],
  };
}

function* emittedSpans(annotation: Annotation, text: string): Generator<MappedSpan> {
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
  for (const line of splitLines(text)) {
    if (line.start === line.end) continue;
    while (spans[first].textEnd <= line.start) ++first;

    let last = first;
    while (last + 1 < spans.length && spans[last + 1].textStart < line.end) ++last;

    const lineSpans = spans.slice(first, last + 1);
    const lineText = text.slice(line.start, line.end);
    if (lineText === sourceOfLine(source, lineSpans, line.start, line.end)) continue;
    yield { position: sourceOffset(lineSpans[0], line.start), text: lineText };
  }
}

/** Returns the source from the first character the transformed line comes from to the last. */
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

function hasSource(span: MappedSpan): boolean {
  return span.sourceEnd > span.sourceStart;
}
