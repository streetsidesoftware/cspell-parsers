import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { commonmark } from 'commonmark.json';
import { describe, expect, it } from 'vitest';

import { findProblems } from './findProblems.ts';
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

/** Checks the properties that hold for any input, and that every piece was found in the source. */
function check(content: string): string[] {
  const source = content.toWellFormed();
  const root = parseMarkdown(source);
  const pieces = [...collectPieces(source, root)];
  const words = pieces
    .filter((piece) => piece.kind === 'text' || piece.kind === 'linkText')
    .map((piece) => textOf(piece.units))
    .join('')
    .replace(/\s+/g, '');
  return [
    ...findProblems(content, parse(content, 'README.md').parsedTexts),
    ...pieces.filter((piece) => piece.isApproximate).map((piece) => `not found: ${JSON.stringify(piece)}`),
    ...(words === wordsOfTree(source) ? [] : [`text was lost: ${JSON.stringify(content)}`]),
  ];
}

/**
 * All words of the tree's text nodes, in order, to check that none is lost.
 *
 * Skips what becomes a URL or alt text.
 */
function wordsOfTree(source: string): string {
  const stack = [parseMarkdown(source)];
  let text = '';
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.type === 'text') text += node.value ?? '';
    if (node.type === 'link' && source[node.position?.start.offset ?? 0] !== '[') continue;
    for (const child of node.children?.toReversed() ?? []) stack.push(child);
  }
  return text.replace(/\s+/g, '');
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
    const random = (n: number) => (seed = (seed * 48271) % 0x7fffffff) % n;
    for (let i = 0; i < 5000; i++) {
      const content = Array.from({ length: 1 + random(16) }, () => tokens[random(tokens.length)]).join('');
      expect(() => [...parse(content, 'README.md').parsedTexts], JSON.stringify(content)).not.toThrow();
    }
  });

  it.each([
    ['quotes', '>'.repeat(5000) + ' word'],
    ['lists', '- '.repeat(5000) + 'word'],
    ['emphasis', '*a '.repeat(50_000) + 'b*'.repeat(50_000)],
    ['images', '!['.repeat(50_000) + 'a' + '](b)'.repeat(50_000)],
  ])('on deeply nested %s', (_, content) => {
    const parsedTexts = [...parse(content, 'README.md').parsedTexts];
    expect(parsedTexts.length).toBeGreaterThan(0);
  });

  it('gives the file as it is when the library fails, and recovers', () => {
    const content = '!['.repeat(100_000) + 'a' + '](b)'.repeat(100_000);
    expect([...parse(content, 'README.md').parsedTexts]).toEqual([{ text: content, range: [0, content.length] }]);
    expect([...parse('*a*', 'README.md').parsedTexts]).toEqual([{ text: 'a', range: [1, 2] }]);
  });
});

it('keeps the filename and content', () => {
  expect(parse('one', 'README.md')).toMatchObject({ content: 'one', filename: 'README.md' });
});
