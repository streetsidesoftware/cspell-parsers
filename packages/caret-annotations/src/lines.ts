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
    const line = lineAt(text, start);
    yield line;
    start = line.next;
  }
}

/** Returns the line that starts at an offset. */
function lineAt(text: string, start: number): LineSpan {
  const lineFeed = text.indexOf('\n', start);
  if (lineFeed < 0) return { start, end: text.length, next: text.length };
  const hasCarriageReturn = lineFeed > start && text[lineFeed - 1] === '\r';
  return { start, end: hasCarriageReturn ? lineFeed - 1 : lineFeed, next: lineFeed + 1 };
}
