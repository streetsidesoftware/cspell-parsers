import { annotateLines } from './annotate.ts';
import { writeLines } from './collapse.ts';
import { splitLines } from './lines.ts';
import { formatRow } from './render.ts';
import type { Annotation, CaretTextOptions } from './types.ts';

/**
 * Returns one segment of a `.caret` file, which shows a source text with its annotations.
 *
 * Give the annotations in the order their rows should have, normally sorted by where they start.
 *
 * Every line of the segment ends with a line break, so segments can be joined into one `.caret` file.
 */
export function caretText(source: string, annotations: Iterable<Annotation>, options: CaretTextOptions = {}): string {
  const { frontMatter = '', header = '', omittedLinesBefore = 0, tabWidth = 4, replacements } = options;
  const { collapse = true, contextLines = 1 } = options;

  const lines = annotateLines(source, annotations, { tabWidth, replacements });
  const written = writeLines(lines, { collapse, contextLines, omittedLinesBefore });

  let segment = frontMatterBlock(frontMatter);
  for (const line of headerLines(header)) segment += line + '\n';
  for (const line of written) segment += line + '\n';
  return segment;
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
