import type { MarkdownNode } from './markdownTree.ts';
import { parseMarkdown } from './satteri/index.ts';
import type { AlignOptions, Unit } from './sourceText.ts';
import {
  align,
  decode,
  makeUnit,
  nextLineBreak,
  splitUnits,
  textOf,
  trimmedEndLength,
  verbatimUnit,
} from './sourceText.ts';

/**
 * What a piece is, for the tests.
 *
 * It isn't a tag, and cspell doesn't get it.
 */
type PieceKind =
  | 'text'
  | 'linkText'
  | 'alt'
  | 'url'
  | 'title'
  | 'inlineCode'
  | 'code'
  | 'codeMeta'
  | 'inlineMath'
  | 'math'
  | 'frontMatter'
  | 'html';

interface Piece {
  readonly kind: PieceKind;
  readonly units: readonly Unit[];
  /** True if the clean text wasn't found in the source, so the piece is the source itself, markup included. */
  readonly isAsWritten?: boolean;
}

/** Splits a Markdown file into pieces of clean text. */
export function* collectPieces(source: string, root: MarkdownNode): Generator<Piece> {
  const stack = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    switch (node.type) {
      case 'paragraph':
      case 'heading':
      case 'tableCell':
        yield* collectInlinePieces(source, node.children ?? []);
        break;
      case 'code':
        yield* codeBlock(source, node, 'code');
        break;
      case 'math':
        yield* codeBlock(source, node, 'math');
        break;
      case 'yaml':
      case 'toml':
        yield* valuePiece('frontMatter', node.value, alignBlock(source, node), nodeAsWritten(source, node));
        break;
      case 'html':
        yield* html(source, node);
        break;
      case 'definition':
        yield* linkTarget(source, node, findLabelEnd(source, startOf(node), endOf(node)) + 2, endOf(node));
        break;
      default:
        pushReversed(stack, node.children);
    }
  }
}

function startOf(node: MarkdownNode): number {
  return node.position?.start.offset ?? 0;
}

function endOf(node: MarkdownNode): number {
  return node.position?.end.offset ?? startOf(node);
}

function pushReversed<T>(stack: T[], items: readonly T[] = []): void {
  for (let i = items.length - 1; i >= 0; i--) stack.push(items[i] as T);
}

/** Yields the piece for `value`, or the source as it's `written` if `units` couldn't be found. */
function* valuePiece(
  kind: PieceKind,
  value: string | null | undefined,
  units: Unit[] | undefined,
  written: Unit,
): Generator<Piece> {
  if (!value) return;
  yield units ? { kind, units } : { kind, units: [written], isAsWritten: true };
}

function nodeAsWritten(source: string, node: MarkdownNode): Unit {
  return verbatimUnit(source, startOf(node), endOf(node));
}

// Blocks

const WHOLE_LINES: AlignOptions = { notation: 'literal', allowMoreLines: true };
const fence = /^ {0,3}(?:`{3,}|~{3,}|\${2,}|---|\+\+\+)/;

function* codeBlock(source: string, node: MarkdownNode, kind: 'code' | 'math'): Generator<Piece> {
  const meta = node.meta?.trim();
  if (meta) {
    const start = startOf(node);
    const lineEnd = nextLineBreak(source, start, endOf(node)).index;
    const units = alignEnd(source, start, lineEnd, meta);
    yield* valuePiece('codeMeta', meta, units, verbatimUnit(source, start, lineEnd));
  }
  yield* valuePiece(kind, node.value, alignBlock(source, node), nodeAsWritten(source, node));
}

/** Finds `value` at the end of a line, such as the words after the language of a code block. */
function alignEnd(source: string, start: number, lineEnd: number, value: string): Unit[] | undefined {
  const units = decode(source, start, lineEnd, 'text');
  const text = textOf(units).trimEnd();
  if (!text.endsWith(value)) return undefined;
  return splitUnits(source, splitUnits(source, units, text.length)[0], text.length - value.length)[1];
}

/** Aligns a block whose content is whole lines, with or without a fence around it. */
function alignBlock(source: string, node: MarkdownNode): Unit[] | undefined {
  const { value = '' } = node;
  const start = startOf(node);
  const end = endOf(node);
  const { index, length } = nextLineBreak(source, start, end);
  const fenced = fence.test(source.slice(start, index)) && align(source, index + length, end, value, WHOLE_LINES);
  return fenced || align(source, start, end, value, WHOLE_LINES);
}

function* html(source: string, node: MarkdownNode): Generator<Piece> {
  const units = align(source, startOf(node), endOf(node), node.value ?? '', WHOLE_LINES);
  yield* valuePiece('html', node.value, units, nodeAsWritten(source, node));
}

// Inline content

/** A run of text, or another piece that stands between two runs. */
type InlineItem = Run | Piece;

interface Run {
  readonly kind: 'text' | 'linkText';
  units: Unit[];
  isAsWritten?: boolean;
  /** True if only link edges and link targets are between this run and the previous one, so a word can continue into it. */
  readonly continues: boolean;
}

/** Collects the pieces of a paragraph, heading, or cell. */
function collectInlinePieces(source: string, nodes: readonly MarkdownNode[]): Piece[] {
  const inline = new InlineBuilder();
  const stack: (MarkdownNode | LinkEnd)[] = [];
  pushReversed(stack, nodes);
  for (let item = stack.pop(); item; item = stack.pop()) {
    if ('linkToEnd' in item) {
      addLinkEnd(source, inline, item.linkToEnd);
      continue;
    }
    const isLink = item.type === 'link' || item.type === 'linkReference';
    if (isLink && source[startOf(item)] === '[') {
      inline.crossLinkEdge('linkText');
      stack.push({ linkToEnd: item });
      pushReversed(stack, item.children);
    } else if (!isLink && item.children) {
      pushReversed(stack, item.children);
    } else {
      addLeaf(source, inline, item);
    }
  }
  joinWords(source, inline.runs);
  // Between two links there's often nothing but a space.
  return inline.items.filter((item) => item.units.some((unit) => /\S/.test(unit.text)));
}

/** Stands on the stack below the content of a link, so it's reached after that content. */
interface LinkEnd {
  readonly linkToEnd: MarkdownNode;
}

class InlineBuilder {
  readonly items: InlineItem[] = [];
  readonly runs: Run[] = [];
  #run: Run | undefined;
  #kind: Run['kind'] = 'text';
  /** Whether a word can continue from the last run into the next one. */
  #continues = false;

  addUnits(units: readonly Unit[], isAsWritten = false): void {
    const run = (this.#run ??= this.#startRun());
    for (const unit of units) run.units.push(unit);
    if (isAsWritten) run.isAsWritten = true;
  }

  /** Adds pieces that end the current run, and any word in it. */
  addPieces(pieces: Iterable<Piece>): void {
    this.#run = undefined;
    this.#continues = false;
    for (const piece of pieces) this.items.push(piece);
  }

  /** Adds the address and title of a link, which a word can run past. */
  addLinkTarget(pieces: Iterable<Piece>): void {
    for (const piece of pieces) this.items.push(piece);
  }

  /**
   * Ends the current run where a link starts or ends.
   *
   * The next run is of this `kind`.
   */
  crossLinkEdge(kind: Run['kind']): void {
    this.#run = undefined;
    this.#kind = kind;
  }

  #startRun(): Run {
    const run: Run = { kind: this.#kind, units: [], continues: this.#continues };
    this.#continues = true;
    this.items.push(run);
    this.runs.push(run);
    return run;
  }
}

function addLinkEnd(source: string, inline: InlineBuilder, link: MarkdownNode): void {
  if (link.type === 'link') {
    const lastChild = link.children?.at(-1);
    const textEnd = lastChild ? endOf(lastChild) : startOf(link) + 1;
    inline.addLinkTarget(linkTarget(source, link, source.indexOf('](', textEnd) + 2, endOf(link) - 1));
  }
  inline.crossLinkEdge('text');
}

function addLeaf(source: string, inline: InlineBuilder, node: MarkdownNode): void {
  switch (node.type) {
    case 'text': {
      const units = alignText(source, node);
      inline.addUnits(units ?? [nodeAsWritten(source, node)], !units);
      break;
    }
    case 'break':
      inline.addUnits([makeUnit(source, startOf(node), endOf(node), '\n')]);
      break;
    case 'inlineCode':
      inline.addPieces(spanPiece(source, node, 'inlineCode', '`'));
      break;
    case 'inlineMath':
      inline.addPieces(spanPiece(source, node, 'inlineMath', '$'));
      break;
    case 'html':
      inline.addPieces(html(source, node));
      break;
    case 'image':
    case 'imageReference':
      inline.addPieces(image(source, node));
      break;
    case 'link':
    case 'linkReference':
      inline.addPieces(writtenOutUrl(source, node));
      break;
    default:
      // Anything else has nothing to check, such as a reference to a footnote.
      inline.addPieces([]);
  }
}

function alignText(source: string, node: MarkdownNode): Unit[] | undefined {
  const { value = '' } = node;
  return (
    align(source, startOf(node), endOf(node), value, { notation: 'text' }) ??
    align(source, startOf(node), endOf(node), value, { notation: 'literal' })
  );
}

const wordEnd = /[\p{L}\p{M}]$/u;
const wordStart = /^[\p{L}\p{M}'’]+/u;

/**
 * Moves the rest of a word that crosses the edge of a link to the run it starts in.
 *
 * An example is the `s` of `[parser](address)s`.
 */
function joinWords(source: string, runs: readonly Run[]): void {
  let previous: Run | undefined;
  for (const run of runs) {
    if (previous && run.continues && wordEnd.test(previous.units.at(-1)?.text.slice(-2) ?? '')) {
      const text = textOf(run.units);
      const rest = wordStart.exec(text)?.[0] ?? '';
      const [moved, kept] = splitUnits(source, run.units, trimmedEndLength(rest, "'’"));
      for (const unit of moved) previous.units.push(unit);
      run.units = kept;
      if (!kept.length) continue;
    }
    previous = run;
  }
}

function spanPiece(
  source: string,
  node: MarkdownNode,
  kind: 'inlineCode' | 'inlineMath',
  marker: string,
): Generator<Piece> {
  return valuePiece(kind, node.value, alignSpan(source, node, marker), nodeAsWritten(source, node));
}

/** Aligns inline code or math, which can be fenced by any number of `marker`. */
function alignSpan(source: string, node: MarkdownNode, marker: string): Unit[] | undefined {
  const { value = '' } = node;
  let start = startOf(node);
  let end = endOf(node);
  while (source[start] === marker && source[end - 1] === marker && end - start >= 2) {
    start++;
    end--;
  }
  // A line break next to the markers counts as a space, and one space is removed on each side.
  const content = source.slice(start, end);
  const firstBreak = /^(?:\r\n|\n|\r)?/.exec(content)?.[0].length ?? 0;
  let contentEnd = trimmedEndLength(content, ' \t>');
  if (content[contentEnd - 1] === '\n') contentEnd--;
  if (content[contentEnd - 1] === '\r') contentEnd--;
  return (
    alignSpanContent(source, start, end, value) ??
    alignSpanContent(source, start + firstBreak, end, value) ??
    alignSpanContent(source, start + firstBreak, start + contentEnd, value)
  );
}

function alignSpanContent(source: string, start: number, end: number, value: string): Unit[] | undefined {
  return (
    align(source, start, end, value, { notation: 'literal' }) ??
    align(source, start, end, value, { notation: 'tableCell' })
  );
}

// Links and images

/**
 * Yields an address written out in a sentence, as in `<https://example.com>`.
 *
 * The library can add a protocol to its `url`, so the address comes from the source.
 */
function* writtenOutUrl(source: string, node: MarkdownNode): Generator<Piece> {
  const isBracketed = source[startOf(node)] === '<';
  const start = startOf(node) + (isBracketed ? 1 : 0);
  const end = endOf(node) - (isBracketed ? 1 : 0);
  yield { kind: 'url', units: [verbatimUnit(source, start, end)] };
}

function* image(source: string, node: MarkdownNode): Generator<Piece> {
  const { start, labelEnd, units } = findAlt(source, node);
  yield* valuePiece('alt', node.alt, units, verbatimUnit(source, start, labelEnd ?? endOf(node)));
  if (node.type === 'image') yield* linkTarget(source, node, (labelEnd ?? start) + 2, endOf(node) - 1);
}

/**
 * Yields the address and title of a link, image, or definition.
 *
 * The library gives both without a position.
 * They're read from `start`, and compared with what it gave.
 */
function* linkTarget(source: string, node: MarkdownNode, start: number, end: number): Generator<Piece> {
  const from = skipBlanks(source, start, end);
  const to = findAddressEnd(source, from, end);
  const isBracketed = source[from] === '<';
  const url = decode(source, isBracketed ? from + 1 : from, isBracketed ? to - 1 : to, 'text');
  const isFound = textOf(url) === (node.url ?? '');
  yield* valuePiece('url', node.url, isFound ? url : undefined, verbatimUnit(source, from, to));

  if (!node.title) return;
  const titleStart = skipBlanks(source, to, end) + 1;
  let titleEnd = end;
  while (titleEnd > titleStart && /[ \t\r\n>]/.test(source[titleEnd - 1] ?? '')) titleEnd--;
  const title = isFound ? align(source, titleStart, titleEnd - 1, node.title, { notation: 'text' }) : undefined;
  yield* valuePiece('title', node.title, title, verbatimUnit(source, titleStart, titleEnd - 1));
}

/** Skips spaces and line breaks, with the quote markers that can follow a line break. */
function skipBlanks(source: string, start: number, end: number): number {
  let i = start;
  let isNewLine = false;
  for (; i < end; i++) {
    const c = source[i];
    if (c === '\n' || c === '\r') isNewLine = true;
    else if (c !== ' ' && c !== '\t' && !(c === '>' && isNewLine)) break;
  }
  return i;
}

function findAddressEnd(source: string, start: number, end: number): number {
  const isBracketed = source[start] === '<';
  let depth = 0;
  for (let i = start; i < end; i++) {
    const c = source[i] ?? '';
    // A space or line break can't be escaped, so it ends the address, as in `[docs](C:\docs\ "Title")`.
    if (c === '\\' && /\S/.test(source[i + 1] ?? '')) i++;
    else if (isBracketed) {
      if (c === '>') return i + 1;
    } else if (c <= ' ') return i;
    else if (c === '(') depth++;
    else if (c === ')' && --depth < 0) return i;
  }
  return end;
}

/**
 * Finds the `]:` of a definition.
 *
 * A label can't contain a bracket that isn't escaped.
 */
function findLabelEnd(source: string, start: number, end: number): number {
  for (let i = start; i < end; i++) {
    if (source[i] === '\\') i++;
    else if (source[i] === ']') return i;
  }
  return end;
}

/** How many levels of images in the alt text of images are looked at. */
const MAX_ALT_DEPTH = 8;
/** How many closing brackets are tried as the end of an alt text. */
const MAX_ALT_ENDS = 8;

interface Alt {
  readonly start: number;
  /** Where the `]` after the alt text is, if it was found. */
  readonly labelEnd?: number;
  readonly units?: Unit[];
}

/**
 * Finds the alt text of an image.
 *
 * The library gives it as plain text, without any formatting, and without positions.
 *
 * Parses what's between the brackets again, and checks that its text is the same.
 */
function findAlt(source: string, node: MarkdownNode, depth = 0): Alt {
  const start = startOf(node) + 2;
  if (depth > MAX_ALT_DEPTH) return { start };
  let firstEnd: number | undefined;
  let tries = 0;
  for (const labelEnd of labelEnds(source, start, endOf(node), node.type === 'image' ? '(' : undefined)) {
    firstEnd ??= labelEnd;
    const units = alignAlt(source, start, labelEnd, node.alt ?? '', depth);
    if (units) return { start, labelEnd, units };
    if (++tries === MAX_ALT_ENDS) break;
  }
  return firstEnd === undefined ? { start } : { start, labelEnd: firstEnd };
}

/** Yields each `]` that can end a label, starting with the first one whose brackets are balanced. */
function* labelEnds(source: string, start: number, end: number, next: string | undefined): Generator<number> {
  const unbalanced: number[] = [];
  let depth = 0;
  for (let i = start; i < end; i++) {
    const c = source[i];
    if (c === '\\') i++;
    else if (c === '[') depth++;
    else if (c === ']') {
      const canEnd = !next || source[i + 1] === next;
      if (depth > 0) {
        depth--;
        if (canEnd && unbalanced.length < MAX_ALT_ENDS) unbalanced.push(i);
      } else if (canEnd) yield i;
    }
  }
  yield* unbalanced;
}

function alignAlt(source: string, start: number, end: number, alt: string, depth: number): Unit[] | undefined {
  // Between quotes, the text can't start a list or a heading, and keeps its spaces.
  // Quote markers become spaces, so every position still matches.
  const text = source.slice(start, end).replace(/(?<=[\r\n])[ \t>]+/g, (prefix) => ' '.repeat(prefix.length));
  const quoted = `"${text}"`;
  const shift = start - 1;
  const units: Unit[] = [];
  let plainText = '';
  const stack: MarkdownNode[] = [parseMarkdown(quoted)];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.children) {
      pushReversed(stack, node.children);
      continue;
    }
    const found = alignAltNode(quoted, node, depth);
    if (!found) return undefined;
    for (const unit of found) units.push({ ...unit, start: unit.start + shift, end: unit.end + shift });
    // Sätteri leaves a hard line break out of the alt text, which would join the words around it.
    if (node.type !== 'break') plainText += node.alt ?? textOf(found);
  }
  if (plainText !== `"${alt}"`) return undefined;
  return splitUnits(source, splitUnits(source, units, 1)[1], textOf(units).length - 2)[0];
}

function alignAltNode(source: string, node: MarkdownNode, depth: number): Unit[] | undefined {
  switch (node.type) {
    case 'text':
      return alignText(source, node);
    case 'inlineCode':
      return alignSpan(source, node, '`');
    case 'inlineMath':
      // Sätteri leaves math out of the alt text.
      return [];
    case 'html':
      return [makeUnit(source, startOf(node), endOf(node), node.value ?? '')];
    case 'break':
      return [makeUnit(source, startOf(node), endOf(node), '\n')];
    case 'image':
    case 'imageReference':
      return findAlt(source, node, depth + 1).units;
  }
  return undefined;
}
