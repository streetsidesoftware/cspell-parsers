import type { TextRange } from './types.ts';

/** Where a line is in a text. */
export interface Line {
  /** The line without its line break. */
  range: TextRange;
  /** The start of the next line, after the line break. */
  nextLineStart: number;
}

/**
 * Splits a text at `\n` and `\r\n`.
 *
 * A trailing line break doesn't start another line.
 */
export function* splitLines(text: string): Generator<Line> {
  let start = 0;
  while (start < text.length) {
    const line = lineAt(text, start);
    yield line;
    start = line.nextLineStart;
  }
}

/** Returns the line that starts at an offset. */
function lineAt(text: string, start: number): Line {
  const lineFeedOffset = text.indexOf('\n', start);
  if (lineFeedOffset < 0) return { range: [start, text.length], nextLineStart: text.length };
  const crLen = lineFeedOffset > start && text[lineFeedOffset - 1] === '\r' ? 1 : 0;
  return { range: [start, lineFeedOffset - crLen], nextLineStart: lineFeedOffset + 1 };
}
