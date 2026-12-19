import { annotateLines } from './annotate.ts';
import { writeLines } from './collapse.ts';
import { splitLines } from './lines.ts';
import { formatRow } from './render.ts';
import type { Annotation, CaretTextOptions } from './types.ts';

/**
 * Returns the snapshot of a source text and its annotations, in the caret format.
 *
 * Give the annotations in the order their rows should have, normally sorted by where they start.
 *
 * Every line of the snapshot ends with a line break, so snapshots can be joined into one `.caret` file.
 */
export function caretText(source: string, annotations: Iterable<Annotation>, options: CaretTextOptions = {}): string {
  const { startLine = 1, fromLine = startLine, header = '' } = options;
  const { tabWidth = 4, replacements, collapse = true, contextLines = 1 } = options;

  const lines = annotateLines(source, annotations, { tabWidth, replacements });
  const written = writeLines(lines, { collapse, contextLines, missingLines: startLine - fromLine });

  let snapshot = '';
  for (const line of headerLines(header)) snapshot += line + '\n';
  for (const line of written) snapshot += line + '\n';
  return snapshot;
}

function* headerLines(header: string): Generator<string> {
  for (const line of splitLines(header)) yield formatRow('//', 0, header.slice(line.start, line.end));
}
