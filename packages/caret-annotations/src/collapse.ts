import type { AnnotatedLine } from './annotate.ts';

interface CollapseSettings {
  collapse: boolean;
  contextLines: number;
  /** The number of lines before the first one that the caller left out. */
  omittedLinesBefore: number;
}

/** A row of a segment, without its margin. */
export interface WrittenRow {
  text: string;
  /**
   * The index of the source line that the row belongs to.
   *
   * A marker belongs to the last line it omits. That's -1 when it only stands for lines before the source.
   */
  lineIndex: number;
  isSourceLine: boolean;
}

/** Writes the source lines of a segment and the rows under them, with a marker in place of each run of omitted lines. */
export function* writeLines(lines: Iterable<AnnotatedLine>, settings: CollapseSettings): Generator<WrittenRow> {
  const { collapse, contextLines, omittedLinesBefore } = settings;
  /** Omitted so far, and not written yet. */
  let omitted = omittedLinesBefore;
  /** The rows of the last lines without annotations, which are context if an annotated line follows. */
  let waiting: WrittenRow[][] = [];
  let contextLeft = 0;
  let lineIndex = -1;

  for (const { sourceLine, rows, isAnnotated } of lines) {
    ++lineIndex;
    const written = writtenRows(sourceLine, rows, lineIndex);
    if (collapse && !isAnnotated && contextLeft === 0) {
      waiting.push(written);
      // One more than the context is kept, since a run of one line is shown.
      if (waiting.length > contextLines + 1) {
        waiting.shift();
        ++omitted;
      }
      continue;
    }

    yield* writeWaiting(omitted, waiting, contextLines, lineIndex);
    omitted = 0;
    waiting = [];
    yield* written;
    contextLeft = isAnnotated ? contextLines : contextLeft - 1;
  }

  yield* writeWaiting(omitted, waiting, 0, lineIndex + 1);
}

function writtenRows(sourceLine: string, rows: string[], lineIndex: number): WrittenRow[] {
  const otherRows = rows.map((text) => ({ text, lineIndex, isSourceLine: false }));
  return [{ text: sourceLine, lineIndex, isSourceLine: true }, ...otherRows];
}

/**
 * Writes a marker for the omitted lines, then the waiting lines that are shown.
 *
 * The waiting lines end just before the line with the index `nextIndex`.
 */
function* writeWaiting(
  omitted: number,
  waiting: WrittenRow[][],
  contextLines: number,
  nextIndex: number,
): Generator<WrittenRow> {
  const extra = Math.max(waiting.length - contextLines, 0);
  const total = omitted + extra;
  // A single line is shown, since a marker wouldn't be shorter. There's nothing to show for a line the caller left out.
  const isShown = omitted === 0 && extra === 1;
  const shown = isShown ? waiting : waiting.slice(extra);
  if (total > 0 && !isShown) {
    const text = `@@ ${total} ${total === 1 ? 'line' : 'lines'} @@`;
    yield { text, lineIndex: nextIndex - shown.length - 1, isSourceLine: false };
  }
  for (const rows of shown) yield* rows;
}
