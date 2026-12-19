import type { AnnotatedLine } from './annotate.ts';

interface CollapseSettings {
  collapse: boolean;
  contextLines: number;
  /** The number of lines before the first one that the caller left out. */
  omittedLinesBefore: number;
}

/** Writes the source lines of a segment and the rows under them, with a marker in place of each run of omitted lines. */
export function* writeLines(lines: Iterable<AnnotatedLine>, settings: CollapseSettings): Generator<string> {
  const { collapse, contextLines, omittedLinesBefore } = settings;
  /** Omitted so far, and not written yet. */
  let omitted = omittedLinesBefore;
  /** The last lines without rows, which are context if a line with rows follows. */
  let waiting: string[] = [];
  let contextLeft = 0;

  for (const { sourceLine, rows } of lines) {
    const hasRows = rows.length > 0;
    if (collapse && !hasRows && contextLeft === 0) {
      waiting.push(sourceLine);
      // One more than the context is kept, since a run of one line is shown.
      if (waiting.length > contextLines + 1) {
        waiting.shift();
        ++omitted;
      }
      continue;
    }

    yield* writeWaiting(omitted, waiting, contextLines);
    omitted = 0;
    waiting = [];
    yield sourceLine;
    yield* rows;
    contextLeft = hasRows ? contextLines : contextLeft - 1;
  }

  yield* writeWaiting(omitted, waiting, 0);
}

/** Writes a marker for the omitted lines, then the waiting lines that are shown. */
function* writeWaiting(omitted: number, waiting: string[], contextLines: number): Generator<string> {
  const extra = Math.max(waiting.length - contextLines, 0);
  const total = omitted + extra;
  // A single line is shown, since a marker wouldn't be shorter. There's nothing to show for a line the caller left out.
  const isShown = omitted === 0 && extra === 1;
  if (total > 0 && !isShown) yield `@@ ${total} ${total === 1 ? 'line' : 'lines'} @@`;
  yield* isShown ? waiting : waiting.slice(extra);
}
