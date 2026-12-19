import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { commonmark } from 'commonmark.json';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { findProblems } from './findProblems.ts';
import type { MarkdownNode } from './markdownTree.ts';
import { parse } from './parsers.ts';
import { collectPieces } from './pieces.ts';
import { parseMarkdown } from './satteri/index.ts';
import { textOf } from './sourceText.ts';

const repoDir = join(import.meta.dirname, '../../..');
const exclude = ['**/node_modules/**', '.claude/**'];
const repoFiles = globSync('**/*.md', { cwd: repoDir, exclude });

function readFixture(name: string): string {
  return readFileSync(join(import.meta.dirname, '../fixtures', name), 'utf8');
}

/** Checks the properties that hold for any input, and that the pieces have all the text the library found. */
function check(content: string): string[] {
  const source = content.toWellFormed();
  const root = parseMarkdown(source);
  const found: Record<string, string> = {};
  const pieces = [...collectPieces(source, root)];
  for (const piece of pieces) addText(found, piece.kind, textOf(piece.units));
  const problems = findProblems(content, parse(content, 'README.md').parsedTexts);
  for (const [kind, text] of Object.entries(textOfTree(source, root))) {
    if (found[kind] !== text) problems.push(`${kind} differs: ${JSON.stringify([content, text, found[kind]])}`);
  }
  const urls = new Set(pieces.filter((piece) => piece.kind === 'url').map((piece) => textOf(piece.units)));
  const missing = urlsOfTree(source, root).filter((url) => !urls.has(url));
  return problems.concat(missing.map((url) => `address not found: ${JSON.stringify([content, url])}`));
}

/** The text of the tree for each kind of piece, except alt texts, which have no positions. */
function textOfTree(source: string, root: MarkdownNode): Record<string, string> {
  const texts: Record<string, string> = {};
  const stack = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    const isWrittenOut = node.type === 'link' && source[node.position?.start.offset ?? 0] !== '[';
    if (node.value) addText(texts, kinds[node.type] ?? node.type, node.value);
    if (node.title) addText(texts, 'title', node.title);
    if (isWrittenOut) continue;
    for (const child of node.children?.toReversed() ?? []) stack.push(child);
  }
  return texts;
}

/** The addresses of the tree, except those written out in a sentence, which the library can change. */
function urlsOfTree(source: string, root: MarkdownNode): string[] {
  const urls: string[] = [];
  const stack = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    const isWrittenOut = node.type === 'link' && source[node.position?.start.offset ?? 0] !== '[';
    if (node.url?.trim() && !isWrittenOut) urls.push(node.url);
    for (const child of node.children ?? []) stack.push(child);
  }
  return urls;
}

const kinds: Record<string, string> = { yaml: 'frontMatter', toml: 'frontMatter' };

/** Leaves out white space and `>`, which can be a quote marker or text. */
function addText(texts: Record<string, string>, kind: string, text: string): void {
  const words = text.replace(/[\s>]+/g, '');
  if (words) texts[kind] = (texts[kind] ?? '') + words;
}

/** Puts `first` before the first line, and `rest` before the others. */
function nest(content: string, first: string, rest: string): string {
  return first + content.replaceAll('\n', `\n${rest}`);
}

describe('every piece maps back to where it is written', () => {
  it.each(repoFiles)('in %s', (file) => {
    expect(check(readFileSync(join(repoDir, file), 'utf8'))).toEqual([]);
  });

  it.each([
    ['as they are', (s: string) => s],
    ['with Windows line endings', (s: string) => s.replaceAll('\n', '\r\n')],
    ['after a byte order mark', (s: string) => `\uFEFF${s}`],
    ['after an emoji', (s: string) => `\u{1F600} ${s}`],
    ['in a quote', (s: string) => nest(s, '> ', '> ')],
    ['in a quote indented by tabs', (s: string) => nest(s, '>\t', '>\t')],
    ['in a quote with lazy lines', (s: string) => nest(s, '> ', '')],
    ['in a list', (s: string) => nest(s, '10. ', '    ')],
    ['in a quote in a list in a quote', (s: string) => nest(s, '> - > ', '>   > ')],
    ['in a footnote', (s: string) => nest(s, '[^z]: ', '    ')],
  ])('in the CommonMark examples, %s', (_, change) => {
    expect(commonmark.flatMap(({ markdown }) => check(change(markdown)))).toEqual([]);
  });

  it.each(['varied.md', 'page.mdx'])('in %s, cut at every position', (name) => {
    const content = readFixture(name);
    const problems = [];
    for (let i = 0; i <= content.length; i++) {
      problems.push(...check(content.slice(0, i)), ...check(content.slice(i)));
    }
    expect(problems).toEqual([]);
  });
});

describe('parse never throws', () => {
  it('on random Markdown', () => {
    const tokens =
      '* ** _ ~~ ` ``` $ $$ [ ] ( ) < > ![ ]( [^a] [^a]: [r] \\ &amp; &eacute; # - 1. | |-|-| --- === <b> <!-- --> word é'
        .split(' ')
        .concat(
          ' ',
          ' ',
          '    ',
          '\t',
          '\n',
          '\n',
          '\n\n',
          '\r\n',
          '> ',
          '\u{1F600}',
          '\uD83D',
          '\0',
          '\uFEFF',
          '\u2028',
        );
    let seed = 1;
    for (let i = 0; i < 5000; i++) {
      const content = Array.from({ length: 1 + random(16) }, () => tokens[random(tokens.length)]).join('');
      expect(() => [...parse(content, 'README.md').parsedTexts], JSON.stringify(content)).not.toThrow();
    }

    /** Gives the same numbers on every run. */
    function random(limit: number): number {
      seed = (seed * 48271) % 0x7fffffff;
      return seed % limit;
    }
  });

  it('gives the file as it is when the library throws', async () => {
    vi.resetModules();
    vi.doMock('./satteri/index.ts', () => ({
      parseMarkdown() {
        throw new Error('The library failed');
      },
    }));
    onTestFinished(() => {
      vi.doUnmock('./satteri/index.ts');
      vi.resetModules();
    });
    const { parse } = await import('./parsers.ts');
    expect([...parse('**a** b', 'README.md').parsedTexts]).toEqual([{ text: '**a** b', range: [0, 7] }]);
  });
});

it('keeps the filename and content', () => {
  expect(parse('one', 'README.md')).toMatchObject({ content: 'one', filename: 'README.md' });
});
