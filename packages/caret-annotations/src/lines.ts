/** The offsets of one line in a text. */
export interface LineSpan {
  start: number;
  /** The end of the line's characters, before its line break. */
  end: number;
  /** The start of the next line, after the line break. */
  next: number;
}

/**
 * Splits a text at `\n` and `\r\n`.
 *
 * A trailing line break doesn't start another line.
 */
export function* splitLines(text: string): Generator<LineSpan> {
  let start = 0;
  while (start < text.length) {
    const lineFeed = text.indexOf('\n', start);
    if (lineFeed < 0) {
      yield { start, end: text.length, next: text.length };
      return;
    }
    const hasCarriageReturn = lineFeed > start && text[lineFeed - 1] === '\r';
    yield { start, end: hasCarriageReturn ? lineFeed - 1 : lineFeed, next: lineFeed + 1 };
    start = lineFeed + 1;
  }
}
