import type { ParsedText, ParseResult } from '@cspell/cspell-types';
import type { IParser } from '@internal/utils';
import { createPluginParserWithFilterTags } from '@internal/utils';

import type { MarkdownNode } from './markdownTree.ts';
import { collectPieces } from './pieces.ts';
import { parseMarkdown } from './satteri/index.ts';
import { toParsedText } from './sourceText.ts';

const BYTE_ORDER_MARK = '\uFEFF';

/** Splits Markdown into pieces of clean text, each with a map back to its place in the file. */
export function parse(content: string, filename: string): ParseResult {
  return { content, filename, parsedTexts: parseTexts(content) };
}

function* parseTexts(content: string): Generator<ParsedText> {
  // Half an emoji, at the end of a fragment, isn't valid UTF-8. `toWellFormed` replaces it and keeps the length.
  const wellFormed = content.toWellFormed();
  const offset = wellFormed.startsWith(BYTE_ORDER_MARK) ? 1 : 0;
  const source = offset ? wellFormed.slice(offset) : wellFormed;

  let root: MarkdownNode;
  try {
    root = parseMarkdown(source);
  } catch {
    // Nested too deeply for the library. Checking the file as plain text is better than skipping it.
    yield { text: content, range: [0, content.length] };
    return;
  }
  for (const piece of collectPieces(source, root)) {
    const parsedText = toParsedText(source, piece.units, offset);
    if (parsedText) yield parsedText;
  }
}

export const supportedFileTypes: readonly string[] = Object.freeze(['markdown']);

/** The parser has no tags yet, so there's nothing to filter on. */
export const parsers: readonly IParser[] = [
  createPluginParserWithFilterTags({ name: 'markdown', parse, supportedFileTypes, tags: {} }),
];
