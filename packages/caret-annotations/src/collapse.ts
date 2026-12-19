import type { AnnotatedLine } from './annotate.ts';

interface CollapseSettings {
  collapse: boolean;
  contextLines: number;
  /** The number of lines before the first one that the caller left out. */
  omittedLinesBefore: number;
}

/** A row of a segment, without its margin. */
export interface SegmentRow {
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
export function* collapseLines(lines: Iterable<AnnotatedLine>, settings: CollapseSettings): Generator<SegmentRow> {
  const { collapse, contextLines, omittedLinesBefore } = settings;
  /** The number of omitted lines that no marker stands for yet. */
  let omittedCount = omittedLinesBefore;
  /** The rows of the last lines without annotations, which are context if an annotated line follows. */
  let possibleContext: SegmentRow[][] = [];
  let contextLinesLeft = 0;
  let lineIndex = -1;

  for (const { sourceRow, rows, hasMarks } of lines) {
    ++lineIndex;
    const lineRows = rowsOfLine(sourceRow, rows, lineIndex);
    if (collapse && !hasMarks && contextLinesLeft === 0) {
      possibleContext.push(lineRows);
      // One more than the context is kept, since a run of one line is shown.
      if (possibleContext.length > contextLines + 1) {
        possibleContext.shift();
        ++omittedCount;
      }
      continue;
    }

    yield* writeUnannotatedLines(omittedCount, possibleContext, contextLines, lineIndex);
    omittedCount = 0;
    possibleContext = [];
    yield* lineRows;
    contextLinesLeft = hasMarks ? contextLines : contextLinesLeft - 1;
  }

  yield* writeUnannotatedLines(omittedCount, possibleContext, 0, lineIndex + 1);
}

function rowsOfLine(sourceRow: string, rows: string[], lineIndex: number): SegmentRow[] {
  const otherRows = rows.map((text) => ({ text, lineIndex, isSourceLine: false }));
  return [{ text: sourceRow, lineIndex, isSourceLine: true }, ...otherRows];
}

/**
 * Writes a run of lines without annotations.
 *
 * A marker for the omitted lines comes first, then the lines that are shown.
 *
 * The run stops just before the line with the index `stopIndex`.
 */
function* writeUnannotatedLines(
  omittedCount: number,
  possibleContext: SegmentRow[][],
  contextLines: number,
  stopIndex: number,
): Generator<SegmentRow> {
  const excessCount = Math.max(possibleContext.length - contextLines, 0);
  const markerLineCount = omittedCount + excessCount;
  // A single line is shown, since a marker wouldn't be shorter. There's nothing to show for a line the caller left out.
  const isSingleLineShown = omittedCount === 0 && excessCount === 1;
  const shownLines = isSingleLineShown ? possibleContext : possibleContext.slice(excessCount);
  if (markerLineCount > 0 && !isSingleLineShown) {
    const text = `@@ ${markerLineCount} ${markerLineCount === 1 ? 'line' : 'lines'} @@`;
    yield { text, lineIndex: stopIndex - shownLines.length - 1, isSourceLine: false };
  }
  for (const rows of shownLines) yield* rows;
}
