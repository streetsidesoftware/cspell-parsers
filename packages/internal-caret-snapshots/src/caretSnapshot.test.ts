import type { ParsedText } from '@cspell/cspell-types';
import { describe, expect, it } from 'vitest';

import { caretSnapshot } from './caretSnapshot.ts';
import { plugin } from './test/plugin.ts';

const parser = plugin.getParser('words');

/** Creates a parser that emits the given texts for any content. */
function parserOf(...parsedTexts: ParsedText[]) {
  return { name: 'fake', parse: (content: string, filename: string) => ({ content, filename, parsedTexts }) };
}

/** The front matter of a snapshot of `a.txt`. */
function front(parserName: string): string {
  return `---\nsource: a.txt\nparser: ${parserName}\n---\n`;
}

describe('caretSnapshot', () => {
  it("applies the parser's tag filter", () => {
    const numbers = plugin.customize().filterTags('words', { '*': false, number: true }).getParser('words');
    expect(caretSnapshot(parser, 'one 2\n', 'a.txt')).toBe(front('words') + '> one 2\n# ^^^ word\n');
    expect(caretSnapshot(numbers, 'one 2\n', 'a.txt')).toBe(front('words') + '> one 2\n#     ^ number\n');
  });

  it('gives the front matter and the parser only the base name of the file', () => {
    const filenames: string[] = [];
    const recorder = {
      name: 'recorder',
      parse: (content: string, filename: string) => {
        filenames.push(filename);
        return parser.parse(content, filename);
      },
    };
    const relative = caretSnapshot(recorder, 'one\n', 'fixtures/a.txt');
    const absolute = caretSnapshot(recorder, 'one\n', import.meta.dirname + '/a.txt');
    expect(absolute).toBe(relative);
    expect(filenames).toEqual(['a.txt', 'a.txt']);
  });

  it('sorts by where the texts start, and keeps the order of those that start together', () => {
    const snapshot = caretSnapshot(
      parserOf(
        { text: 'two', range: [4, 7], tags: { c: true } },
        { text: 'one two', range: [0, 7], tags: { b: true } },
        { text: 'one', range: [0, 3], tags: { a: true } },
      ),
      'one two\n',
      'a.txt',
    );
    expect(snapshot).toBe(front('fake') + '> one two\n# ^^^^^^^ b\n# ^^^ a\n#     ^^^ c\n');
  });

  it('repeats the source line after three texts, when more follow', () => {
    const texts = ['a', 'b', 'c', 'd'].map((text, i) => ({
      text,
      range: [i * 2, i * 2 + 1] as const,
      tags: { w: true },
    }));
    expect(caretSnapshot(parserOf(...texts), 'a b c d\n', 'a.txt')).toBe(
      front('fake') + '> a b c d\n# ^ w\n#   ^ w\n#     ^ w\n^ a b c d\n#       ^ w\n',
    );
    expect(caretSnapshot(parserOf(...texts.slice(0, 3)), 'a b c\n', 'a.txt')).toBe(
      front('fake') + '> a b c\n# ^ w\n#   ^ w\n#     ^ w\n',
    );
  });

  it('shows only the enabled tags, and allows a text without any', () => {
    const tags = { on: true, off: false, unset: undefined };
    expect(caretSnapshot(parserOf({ text: 'a', range: [0, 1], tags }), 'a\n', 'a.txt')).toBe(
      front('fake') + '> a\n# ^ on\n',
    );
    expect(caretSnapshot(parserOf({ text: 'a', range: [0, 1] }), 'a\n', 'a.txt')).toBe(front('fake') + '> a\n# ^\n');
  });

  it('shows the scope and the delegate as attributes', () => {
    const delegate = { filename: './a.md/1.js', originFilename: 'a.md', extension: '.js', fileType: 'javascript' };
    const scope = { value: 'code', parent: { value: 'source.md' } };
    const snapshot = caretSnapshot(
      parserOf(
        { text: 'a', range: [0, 1], tags: { code: true }, scope, delegate },
        { text: 'b', range: [2, 3], tags: { text: true }, scope: 'text source.md' },
      ),
      'a b\n',
      'a.md',
    );
    expect(snapshot.split('\n')).toEqual([
      '---',
      'source: a.md',
      'parser: fake',
      '---',
      '> a b',
      '# ^ code',
      '#   scope: code source.md',
      '#   delegate.filename: ./a.md/1.js',
      '#   delegate.originFilename: a.md',
      '#   delegate.extension: .js',
      '#   delegate.fileType: javascript',
      '#   ^ text',
      '#     scope: text source.md',
      '',
    ]);
  });
});
