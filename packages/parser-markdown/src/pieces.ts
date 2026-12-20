import type { MarkdownNode } from './markdownTree.ts';
import type { Notation, Unit } from './sourceText.ts';
import { decode, findLines, linesOf, nextLineBreak, textOf, unitOf } from './sourceText.ts';

/**
 * What a piece is, for the tests.
 *
 * It isn't a tag, and cspell doesn't get it.
 */
type PieceKind =
  | 'text'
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
}

/** Stands on the stack below the content of a link, so it's reached after that content. */
interface LinkEnd {
  readonly type: 'linkEnd';
  readonly link: MarkdownNode;
}

/**
 * Splits a Markdown file into pieces, in the order of the file.
 *
 * Text is split where formatting or a link starts or ends, at HTML entities, and at each line break.
 *
 * Nothing is joined. The markers of formatting, such as `**`, belong to the text they touch, so in `**un**believable` the
 * two pieces touch. A later step can join them.
 *
 * A block in another language, such as code, is one piece.
 *
 * Pieces with only white space are left out, such as `&nbsp;`.
 */
export function* collectPieces(source: string, root: MarkdownNode): Generator<Piece> {
  const markers = new FormattingMarkers();
  for (const piece of allPieces(source, root, markers)) {
    if (/\S/.test(textOf(piece.units))) yield { kind: piece.kind, units: markers.addTo(piece.units) };
  }
}

/** Remembers where the markers of formatting are, such as `**`, so they can be added to the pieces they touch. */
class FormattingMarkers {
  /** From where the content starts to where its marker starts. */
  readonly #starts = new Map<number, number>();
  /** From where the content ends to where its marker ends. */
  readonly #ends = new Map<number, number>();

  remember(node: MarkdownNode): void {
    const first = node.children?.[0];
    const last = node.children?.at(-1);
    if (!first || !last) return;
    this.#starts.set(startOf(first), startOf(node));
    this.#ends.set(endOf(last), endOf(node));
  }

  /** Adds the markers as units without text, so they're in the range of the piece. */
  addTo(units: readonly Unit[]): readonly Unit[] {
    const contentStart = units[0]?.start ?? 0;
    const contentEnd = units.at(-1)?.end ?? 0;
    const start = follow(this.#starts, contentStart);
    const end = follow(this.#ends, contentEnd);
    if (start === contentStart && end === contentEnd) return units;
    return [{ start, end: contentStart, text: '' }, ...units, { start: contentEnd, end, text: '' }];
  }
}

/** Follows the markers of nested formatting, such as `***`, to the outermost one. */
function follow(markers: ReadonlyMap<number, number>, offset: number): number {
  let at = offset;
  for (let next = markers.get(at); next !== undefined && next !== at; next = markers.get(at)) at = next;
  return at;
}

function* allPieces(source: string, root: MarkdownNode, markers: FormattingMarkers): Generator<Piece> {
  const stack: (MarkdownNode | LinkEnd)[] = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if ('link' in node) {
      yield* linkTarget(source, node.link, linkTextEnd(source, node.link) + 2, endOf(node.link) - 1);
      continue;
    }
    const start = startOf(node);
    const end = endOf(node);
    switch (node.type) {
      case 'text':
        yield* textLines(source, 'text', start, end, 'text');
        break;
      case 'inlineCode':
        yield* span(source, node, 'inlineCode', '`');
        break;
      case 'inlineMath':
        yield* span(source, node, 'inlineMath', '$');
        break;
      case 'code':
      case 'math':
        yield* codeMeta(source, node);
        yield block(source, node, node.type);
        break;
      case 'yaml':
      case 'toml':
        yield block(source, node, 'frontMatter');
        break;
      case 'html':
        yield block(source, node, 'html');
        break;
      case 'image':
      case 'imageReference':
        yield* image(source, node);
        break;
      case 'definition':
        yield* linkTarget(source, node, findLabelEnd(source, start + 1, end) + 2, end);
        break;
      case 'link':
        if (source[start] !== '[') {
          yield writtenOutUrl(source, start, end);
          break;
        }
        stack.push({ type: 'linkEnd', link: node });
        pushReversed(stack, node.children);
        break;
      case 'strong':
      case 'emphasis':
      case 'delete':
        markers.remember(node);
        pushReversed(stack, node.children);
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

/**
 * Yields the pieces of each line.
 *
 * An HTML entity is a piece of its own.
 */
function* textLines(source: string, kind: PieceKind, start: number, end: number, notation: Notation): Generator<Piece> {
  for (const line of linesOf(source, start, end)) {
    let units: Unit[] = [];
    for (const unit of decode(source, line.start, line.end, notation)) {
      if (!unit.isEntity) {
        units.push(unit);
        continue;
      }
      if (units.length) yield { kind, units };
      yield { kind, units: [unit] };
      units = [];
    }
    if (units.length) yield { kind, units };
  }
}

/** Yields inline code or math, which can have any number of `marker` around it. */
function* span(
  source: string,
  node: MarkdownNode,
  kind: 'inlineCode' | 'inlineMath',
  marker: string,
): Generator<Piece> {
  let start = startOf(node);
  let end = endOf(node);
  while (source[start] === marker && source[end - 1] === marker && end - start >= 2) {
    start++;
    end--;
  }
  // In a table cell, the backslash of `\|` isn't part of the value.
  yield* textLines(source, kind, start, end, node.value?.includes('\\|') ? 'literal' : 'tableCell');
}

// Blocks

const fence = /^(?:`{3,}|~{3,}|\${2,}|---|\+\+\+)/;
const codeInfo = /^(?:(?:`{3,}|~{3,})[ \t]*\S+|\${2,})[ \t]*/;

/** Yields what follows the language of a code block. */
function* codeMeta(source: string, node: MarkdownNode): Generator<Piece> {
  if (!node.meta) return;
  const lineEnd = nextLineBreak(source, startOf(node), endOf(node)).index;
  const info = codeInfo.exec(source.slice(startOf(node), lineEnd))?.[0] ?? '';
  yield { kind: 'codeMeta', units: decode(source, startOf(node) + info.length, lineEnd, 'text') };
}

/**
 * Creates one piece for a whole block, with or without a fence around it.
 *
 * If its content isn't found, the piece is the block as it's written.
 */
function block(source: string, node: MarkdownNode, kind: PieceKind): Piece {
  const { value = '' } = node;
  const start = startOf(node);
  const end = endOf(node);
  const { index, length } = nextLineBreak(source, start, end);
  const contentStart = kind !== 'html' && fence.test(source.slice(start, index)) ? index + length : start;
  const units = value ? findLines(source, contentStart, end, value) : [];
  return { kind, units: units ?? [unitOf(source, start, end)] };
}

// Links and images

/**
 * Creates the piece for an address written out in a sentence, as in `<https://example.com>`.
 *
 * The library can add a protocol to its `url`, so the address comes from the source.
 */
function writtenOutUrl(source: string, start: number, end: number): Piece {
  const bracket = source[start] === '<' ? 1 : 0;
  return { kind: 'url', units: [unitOf(source, start + bracket, end - bracket)] };
}

/** Yields the alt text as it's written, formatting included, since the library gives no positions in it. */
function* image(source: string, node: MarkdownNode): Generator<Piece> {
  const start = startOf(node) + 2;
  const labelEnd = findLabelEnd(source, start, endOf(node));
  yield* textLines(source, 'alt', start, labelEnd, 'text');
  if (node.type === 'image') yield* linkTarget(source, node, labelEnd + 2, endOf(node) - 1);
}

function linkTextEnd(source: string, link: MarkdownNode): number {
  const lastChild = link.children?.at(-1);
  return source.indexOf('](', lastChild ? endOf(lastChild) : startOf(link) + 1);
}

/** Finds the `]` that ends a label, skipping pairs of brackets in it. */
function findLabelEnd(source: string, start: number, end: number): number {
  let depth = 0;
  for (let i = start; i < end; i++) {
    const c = source[i];
    if (c === '\\') i++;
    else if (c === '[') depth++;
    else if (c === ']' && --depth < 0) return i;
  }
  return end;
}

/**
 * Yields the address and title of a link, image, or definition.
 *
 * The library gives both without a position, so they're read from `start`.
 */
function* linkTarget(source: string, node: MarkdownNode, start: number, end: number): Generator<Piece> {
  const from = skipBlanks(source, start, end);
  const to = findAddressEnd(source, from, end);
  const bracket = source[from] === '<' ? 1 : 0;
  yield { kind: 'url', units: decode(source, from + bracket, to - bracket, 'text') };

  if (!node.title) return;
  const titleStart = skipBlanks(source, to, end) + 1;
  let titleEnd = end;
  while (titleEnd > titleStart && /[ \t\r\n>]/.test(source[titleEnd - 1] ?? '')) titleEnd--;
  yield* textLines(source, 'title', titleStart, titleEnd - 1, 'text');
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
