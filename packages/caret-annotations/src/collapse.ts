import type { AnnotatedLine } from './annotate.ts';

interface CollapseSettings {
  collapse: boolean;
  contextLines: number;
  /** The number of lines before the first one that the caller left out. */
  omittedLinesBefore: number;
}

/** A row of a segment, without its line number margin. */
export interface SegmentRow {
  text: string;
  /**
   * The index of the source line that the row belongs to.
   *
   * A marker belongs to the last line it omits. That's -1 when it only stands for lines before the source.
   */
  lineIndex: number;
  /** Only the first line segment of a source line has a line number. */
  hasLineNumber: boolean;
}

/** Writes the source lines of a segment and the rows under them, with a marker in place of each run of omitted lines. */
export function* segmentRows(lines: Iterable<AnnotatedLine>, settings: CollapseSettings): Generator<SegmentRow> {
  const { collapse, contextLines, omittedLinesBefore } = settings;
  /** The number of omitted lines that no marker stands for yet. */
  let omittedCount = omittedLinesBefore;
  /** What to write for the last lines without marks, which are context if a line with marks follows. */
  let possibleContext: SegmentRow[][] = [];
  let contextLinesLeft = 0;
  let lineIndex = -1;

  for (const line of lines) {
    const { hasMarks } = line;
    ++lineIndex;
    const rows = toSegmentRows(line, lineIndex);
    if (collapse && !hasMarks && contextLinesLeft === 0) {
      possibleContext.push(rows);
      // One more than the context is kept, since a run of one line is shown.
      if (possibleContext.length > contextLines + 1) {
        possibleContext.shift();
        ++omittedCount;
      }
      continue;
    }

    yield* writeLinesWithoutMarks(omittedCount, possibleContext, contextLines, lineIndex);
    omittedCount = 0;
    possibleContext = [];
    yield* rows;
    contextLinesLeft = hasMarks ? contextLines : contextLinesLeft - 1;
  }

  yield* writeLinesWithoutMarks(omittedCount, possibleContext, 0, lineIndex + 1);
}

function toSegmentRows(line: AnnotatedLine, lineIndex: number): SegmentRow[] {
  return line.lineSegments.flatMap((lineSegment, lineSegmentIndex) => [
    { text: lineSegment.text, lineIndex, hasLineNumber: lineSegmentIndex === 0 },
    ...lineSegment.rows.map((text) => ({ text, lineIndex, hasLineNumber: false })),
  ]);
}

/**
 * Writes a run of lines without marks.
 *
 * A marker for the omitted lines comes first, then the lines that are shown.
 *
 * The run stops just before the line with the index `stopIndex`.
 */
function* writeLinesWithoutMarks(
  omittedCount: number,
  possibleContext: SegmentRow[][],
  contextLines: number,
  stopIndex: number,
): Generator<SegmentRow> {
  const excessCount = Math.max(possibleContext.length - contextLines, 0);
  const totalOmittedCount = omittedCount + excessCount;
  // A single line is shown, since a marker wouldn't be shorter. There's nothing to show for a line the caller left out.
  const isSingleLineShown = omittedCount === 0 && excessCount === 1;
  const shownLines = isSingleLineShown ? possibleContext : possibleContext.slice(excessCount);
  if (totalOmittedCount > 0 && !isSingleLineShown) {
    const text = `@@ ${totalOmittedCount} ${totalOmittedCount === 1 ? 'line' : 'lines'} @@`;
    yield { text, lineIndex: stopIndex - shownLines.length - 1, hasLineNumber: false };
  }
  for (const rows of shownLines) yield* rows;
}
