import { annotateLines } from './annotate.ts';
import type { SegmentRow } from './collapse.ts';
import { segmentRows } from './collapse.ts';
import { splitLines } from './lines.ts';
import { formatRow } from './render.ts';
import type { Annotation, CaretOptions } from './types.ts';

/**
 * Returns one segment of a `.caret` file, which shows a source text with its annotations.
 *
 * Give the annotations in the order their rows should have, normally sorted by where they start.
 *
 * Every line of the segment ends with a line break, so segments can be joined into one `.caret` file.
 */
export function caret(source: string, annotations: Iterable<Annotation>, options: CaretOptions = {}): string {
  const { frontMatter = '', header = '' } = options;
  const { omittedLinesBefore = 0, startLineNumberingAt = omittedLinesBefore + 1 } = options;
  const { showLineNumbers = false, lineNumberMarginWidth = 3 } = options;
  const { collapse = true, contextLines = 1 } = options;
  const { annotationsPerSourceLine = 0, showMask = false } = options;
  const { useLineWrapping = false, lineWrappingWidth = 120, labelMarginWidth = 40 } = options;
  const { tabWidth = 4, replacements } = options;

  const lines = annotateLines(source, annotations, {
    tabWidth,
    replacements,
    annotationsPerSourceLine,
    showMask,
    lineWrappingWidth: useLineWrapping ? lineWrappingWidth : Infinity,
    labelMarginWidth,
    lineNumberMarginWidthAt: (lineIndex) => (showLineNumbers ? lineNumberMarginDigitsAt(lineIndex) + 1 : 0),
  });
  const rows = segmentRows(lines, { collapse, contextLines, omittedLinesBefore });

  let segment = frontMatterBlock(frontMatter);
  for (const line of headerLines(header)) segment += line + '\n';
  for (const row of rows) {
    if (showLineNumbers) segment += lineNumberMargin(row);
    segment += row.text + '\n';
  }
  return segment;

  function lineNumberMargin(row: SegmentRow): string {
    const lineNumber = row.hasLineNumber ? String(startLineNumberingAt + row.lineIndex) : '';
    return lineNumber.padStart(lineNumberMarginDigitsAt(row.lineIndex)) + ' ';
  }

  /** Returns the number of digits that the line number margin has room for at a line. */
  function lineNumberMarginDigitsAt(lineIndex: number): number {
    return Math.max(String(startLineNumberingAt + lineIndex).length, lineNumberMarginWidth);
  }
}

/** Puts a `---` line before and after the text. Returns an empty string for an empty text. */
function frontMatterBlock(text: string): string {
  if (!text) return '';
  const lineBreak = text.endsWith('\n') ? '' : '\n';
  return `---\n${text}${lineBreak}---\n`;
}

function* headerLines(header: string): Generator<string> {
  for (const { range } of splitLines(header)) yield formatRow('//', 0, header.slice(...range));
}
