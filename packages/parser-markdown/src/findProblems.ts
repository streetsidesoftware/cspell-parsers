import type { ParsedText } from '@cspell/cspell-types';

/**
 * Checks what has to hold for every piece, whatever the input, and returns what's wrong.
 *
 * A helper for the tests.
 */
export function findProblems(content: string, parsedTexts: Iterable<ParsedText>): string[] {
  const wellFormed = content.toWellFormed();
  const problems: string[] = [];
  for (const parsedText of parsedTexts) {
    const { text, range, map } = parsedText;
    for (const problem of checkPiece(wellFormed, parsedText)) {
      problems.push(`${problem}: ${JSON.stringify({ text, range, map })}`);
    }
  }
  return problems;
}

function* checkPiece(content: string, parsedText: ParsedText): Generator<string> {
  const { text, range, rawText, map } = parsedText;
  const [start, end] = range;
  if (!(0 <= start && start <= end && end <= content.length)) yield 'range outside the file';
  const source = content.slice(start, end);
  if (rawText !== undefined && rawText !== source) yield 'rawText differs from the file';

  const segments = readMap(map, source.length);
  if (segments.some((s) => s.source[0] > s.source[1] || s.text[0] > s.text[1])) yield 'map goes backwards';
  const last = segments.at(-1);
  if (last?.source[1] !== source.length || last.text[1] !== text.length) yield "map doesn't cover both sides";
  for (const segment of segments) {
    const written = source.slice(...segment.source);
    const clean = text.slice(...segment.text);
    if (segment.isVerbatim && written !== clean) yield 'verbatim text differs';
    if (!endsWithDecoded(written, clean)) yield 'decoded text is elsewhere';
  }

  for (const { 0: word, index } of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const written = source.slice(toSource(segments, index), toSource(segments, index + word.length));
    if (!startsLike(written, word) || !endsLike(written, word)) yield `"${word}" maps to ${JSON.stringify(written)}`;
  }
}

/**
 * Whether the decoded text is at the end of how it's written, as it is for an escape or a line break.
 *
 * The exceptions:
 *
 * - A character reference.
 * - A tab read as spaces, which can be before the piece.
 * - A hard line break written as a lone carriage return.
 */
function endsWithDecoded(written: string, clean: string): boolean {
  if (clean === '\n' && written.endsWith('\r')) return true;
  return written.endsWith(clean) || /&[#\w]+;$|\t$|^$/.test(written);
}

interface Segment {
  readonly source: [number, number];
  readonly text: [number, number];
  readonly isVerbatim: boolean;
}

function readMap(map: readonly number[] = [], length: number): Segment[] {
  if (!map.length) return [{ source: [0, length], text: [0, length], isVerbatim: true }];
  const segments: Segment[] = [];
  let source = 0;
  let text = 0;
  let isForced = false;
  for (let i = 0; i < map.length; i += 2) {
    const [a = NaN, b = NaN] = map.slice(i, i + 2);
    if (a || b) {
      segments.push({ source: [source, source + a], text: [text, text + b], isVerbatim: a === b && !isForced });
    }
    isForced = !a && !b;
    source += a;
    text += b;
  }
  return segments;
}

/** Maps an offset the way cspell's `mapOffsetToSrc` does. */
function toSource(segments: readonly Segment[], offset: number): number {
  const segment = segments.find((s) => offset < s.text[1]);
  if (!segment) return segments.at(-1)?.source[1] ?? 0;
  return segment.source[0] + (segment.isVerbatim ? offset - segment.text[0] : 0);
}

/** An escape or a character reference is written differently from the letter it stands for. */
function startsLike(written: string, word: string): boolean {
  return written.startsWith(word.slice(0, 1)) || written.startsWith('&');
}

function endsLike(written: string, word: string): boolean {
  return written.endsWith(word.slice(-1)) || written.endsWith(';');
}
