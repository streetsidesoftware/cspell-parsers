import { materializeMdastTree, MdastReader } from 'satteri';

import type { MarkdownNode, MarkdownRoot } from '../markdownTree.ts';
import { parseMdastWire } from './binding.ts';

/**
 * Sätteri's bit for each Markdown feature we use.
 * Copied from its `generated/parse-options.js`, which it doesn't export.
 */
const PARSE_OPTIONS = [
  1 << 1, // tables
  1 << 2, // footnotes
  1 << 3, // strikethrough
  1 << 4, // task lists
  1 << 7, // YAML front matter
  1 << 8, // TOML front matter
  1 << 10, // math
  1 << 11, // the rest of GFM
].reduce((all, bit) => all | bit);

const BYTE_ORDER_MARK = '\uFEFF';

/**
 * Parses Markdown into an mdast tree. Offsets count from the start of `content`, in UTF-16 units.
 * Throws when the input is nested too deeply for Sätteri.
 */
export function parseMarkdown(content: string): MarkdownRoot {
  // Sätteri removes a byte order mark and doesn't count it. With one more in front, it removes that one.
  const input = content.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK + content : content;
  return materializeMdastTree(new MdastReader(parseMdastWire(input, PARSE_OPTIONS))) as MarkdownNode;
}

/** More than HTML's 2,125 names, so a normal document never fills it. */
const MAX_CACHED_REFERENCES = 4096;
const characterReferences = new Map<string, string>();

/**
 * Decodes a character reference, such as `&eacute;`. Returns it unchanged if it isn't one, such as `&nope;`.
 * Asks Sätteri, so both always agree, and there's no table of names to ship.
 */
export function decodeCharacterReference(reference: string): string {
  const known = characterReferences.get(reference);
  if (known !== undefined) return known;
  // The letters keep a decoded space from being trimmed.
  const decoded = parseMarkdown(`x${reference}x`).children?.[0]?.children?.[0]?.value?.slice(1, -1) ?? reference;
  if (characterReferences.size >= MAX_CACHED_REFERENCES) characterReferences.clear();
  characterReferences.set(reference, decoded);
  return decoded;
}
