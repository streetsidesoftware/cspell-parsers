import type { ParsedText } from '@cspell/cspell-types';

/**
 * Checks what has to hold for every piece, whatever the input. Returns what's wrong, as text for a failing test.
 * Only tests use this.
 */
export function findProblems(content: string, parsedTexts: Iterable<ParsedText>): string[] {
  const problems: string[] = [];
  for (const { text, range, rawText, map } of parsedTexts) {
    const report = (problem: string) => problems.push(`${problem}: ${JSON.stringify({ text, range, map })}`);
    const [start, end] = range;
    if (!(0 <= start && start <= end && end <= content.length)) report('range outside the file');
    const source = content.toWellFormed().slice(start, end);
    if (rawText !== undefined && rawText !== source) report('rawText differs from the file');

    const segments = readMap(map, source.length);
    if (segments.some((s) => s.source[0] > s.source[1] || s.text[0] > s.text[1])) report('map goes backwards');
    const last = segments.at(-1);
    if (last?.source[1] !== source.length || last.text[1] !== text.length) report("map doesn't cover both sides");
    for (const s of segments) {
      const written = source.slice(...s.source);
      const clean = text.slice(...s.text);
      if (s.isVerbatim && written !== clean) report('verbatim text differs');
      // What stays of an escape or a line break is at its end. The exceptions are `&eacute;`, and a tab read as spaces, which can be
      // before the piece.
      if (clean && !written.endsWith(clean) && !/&[#\w]+;$|\t$|^$/.test(written)) report('decoded text is elsewhere');
    }

    for (const { 0: word, index } of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
      const written = source.slice(toSource(segments, index), toSource(segments, index + word.length));
      const isFound = startsLike(written, word) && endsLike(written, word);
      if (!isFound) report(`"${word}" maps to ${JSON.stringify(written)}`);
    }
  }
  return problems;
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
