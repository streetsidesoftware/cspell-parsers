import { describe, expect, it } from 'vitest';

import { collectPieces } from './pieces.ts';
import { parseMarkdown } from './satteri/index.ts';
import { textOf, toParsedText } from './sourceText.ts';

function piecesOf(source: string) {
  return [...collectPieces(source, parseMarkdown(source))];
}

/** Each piece as `[kind, clean text]`. */
function read(source: string): [string, string][] {
  return piecesOf(source).map((piece) => [piece.kind, textOf(piece.units)]);
}

describe('text', () => {
  it.each([
    ['**un**believable', 'unbelievable'],
    ['un*believ*able', 'unbelievable'],
    ['~~un~~believable', 'unbelievable'],
    ['***un**believ*able', 'unbelievable'],
    ['caf&eacute; &#x41;&#66; &nope; R&D', 'café AB &nope; R&D'],
    [String.raw`\*not\* bold \a`, String.raw`*not* bold \a`],
    ['# A **bold** heading #', 'A bold heading'],
    ['A heading\n===', 'A heading'],
    ['> one\n> two\nthree', 'one\ntwo\nthree'],
    ['> - one\n>   two', 'one\ntwo'],
    ['one  \ntwo\\\nthree', 'one\ntwo\nthree'],
    ['one\r\n  two', 'one\r\ntwo'],
    ['a\n    > b', 'a\n> b'],
  ])('%j becomes %j', (source, text) => {
    expect(read(source)).toEqual([['text', text]]);
  });

  it('gives each table cell its own piece', () => {
    expect(read('| a | b \\| c |\n|---|---|\n| `x\\|y` | **d** |')).toEqual([
      ['text', 'a'],
      ['text', 'b | c'],
      ['inlineCode', 'x|y'],
      ['text', 'd'],
    ]);
  });

  it('keeps the text around a footnote, but not its key', () => {
    expect(read('word[^key].\n\n[^key]: The note\n  goes on.')).toEqual([
      ['text', 'word'],
      ['text', '.'],
      ['text', 'The note\ngoes on.'],
    ]);
  });
});

describe('code, math, and front matter', () => {
  it.each([
    ['`` a`b ``', 'inlineCode', 'a`b'],
    ['> `one\n> two`', 'inlineCode', 'one\ntwo'],
    ['``\none\n``', 'inlineCode', 'one'],
    ['```\none\n  two\n```', 'code', 'one\n  two'],
    ['> ```\n> one\n>\n>   two\n> ```', 'code', 'one\n\n  two'],
    ['- ~~~\n  one\n    two\n  ~~~', 'code', 'one\n  two'],
    ['```\nnever closed', 'code', 'never closed'],
    ['    one\n      two', 'code', 'one\n  two'],
    ['>\t\tone', 'code', '  one'],
    ['> > ```\n> > > one\n> > ```', 'code', '> one'],
    ['$x^2$', 'inlineMath', 'x^2'],
    ['> $$\n> E=mc\n> $$', 'math', 'E=mc'],
    ['---\ntitle: one\n---', 'frontMatter', 'title: one'],
    ['+++\ntitle = "one"\n+++', 'frontMatter', 'title = "one"'],
    ['> <div>\n> one\n> </div>', 'html', '<div>\none\n</div>'],
  ])('%j has %s %j', (source, kind, text) => {
    expect(read(source)).toEqual([[kind, text]]);
  });

  it('keeps what follows the language of a code block', () => {
    expect(read('```ts title="a b" {1}\nx\n```')).toEqual([
      ['codeMeta', 'title="a b" {1}'],
      ['code', 'x'],
    ]);
  });
});

describe('links and images', () => {
  it.each([
    ['[guide](</a b> "The \\"title\\"")', 'linkText guide|url /a b|title The "title"'],
    ["> [guide](\n> /url\n> 'one\n> two')", 'linkText guide|url /url|title one\ntwo'],
    ['[a [b] c](/u(r)l&amp;)', 'linkText a [b] c|url /u(r)l&'],
    ['[](/url)', 'url /url'],
    ['![a **b** `c` &amp;](u (t))', 'alt a b c &|url u|title t'],
    ['> ![one\n> two](u)', 'alt one\ntwo|url u'],
    ['![- one [two](x) ![three](y)](u)', 'alt - one two three|url u'],
    ['[![alt](i "t")](u)', 'alt alt|url i|title t|url u'],
    [String.raw`[guide](C:\docs\ "The title")`, String.raw`linkText guide|url C:\docs\|title The title`],
    ['[guide]: C:\\docs\\\n"The title"', String.raw`url C:\docs\|title The title`],
    ['<https://a.b> www.c.d e@f.gh', 'url https://a.b|url www.c.d|url e@f.gh'],
  ])('%j', (source, expected) => {
    expect(
      read(source)
        .map((piece) => piece.join(' '))
        .join('|'),
    ).toBe(expected);
  });

  it('finds the address and title of a reference on their own line, once', () => {
    const source = '[guide][1] and ![the *map*][1]\n\n> [1]:\n>   /url\n>   "The title"';
    expect(read(source)).toEqual([
      ['linkText', 'guide'],
      ['text', ' and '],
      ['alt', 'the map'],
      ['url', '/url'],
      ['title', 'The title'],
    ]);
  });

  it.each([
    ['[parser](x)s are', 'linkText parsers|url x|text  are'],
    ['un[believ](x)able', 'text unbelievable|url x'],
    ["[Jason](x)'s 'own'", "linkText Jason's|url x|text  'own'"],
    ['[one](x)[two](y)', 'linkText onetwo|url x|url y'],
    ['[one](x) two', 'linkText one|url x|text  two'],
    ['[one](x)`two`three', 'linkText one|url x|inlineCode two|text three'],
    ['one[](x)two', 'text onetwo|url x'],
  ])('joins a word that crosses the edge of a link: %j', (source, expected) => {
    expect(
      read(source)
        .map((piece) => piece.join(' '))
        .join('|'),
    ).toBe(expected);
  });

  it.each([
    ['one[`two`](x)three', 'text one|inlineCode two|url x|text three'],
    ['one[![two](y)](x)three', 'text one|alt two|url y|url x|text three'],
    ['[one`two`](x)three', 'linkText one|inlineCode two|url x|text three'],
    ['one![two](y)[three](x)', 'text one|alt two|url y|linkText three|url x'],
  ])('does not join words around code or an image: %j', (source, expected) => {
    expect(
      read(source)
        .map((piece) => piece.join(' '))
        .join('|'),
    ).toBe(expected);
  });

  it('gives the alt text as it is written when it cannot be found', () => {
    // The alt text is parsed on its own, where `[1]` isn't defined.
    const source = '![the [guide][1]](u)\n\n[1]: x';
    const [alt, url] = piecesOf(source);
    expect(alt).toMatchObject({ kind: 'alt', isAsWritten: true });
    expect(alt && toParsedText(source, alt.units)).toEqual({ text: 'the [guide][1]', range: [2, 16] });
    expect(url?.isAsWritten).toBeUndefined();
  });

  it.each([
    ['![first  \nsentence](u)', [2, 18], [5, 5, 3, 1, 8, 8]],
    ['![first\\\nsentence](u)', [2, 17], [5, 5, 2, 1, 8, 8]],
  ])('keeps the words around a line break in an alt text apart: %j', (source, range, map) => {
    const alt = piecesOf(source).find((piece) => piece.kind === 'alt');
    expect(alt && toParsedText(source, alt.units)).toMatchObject({ text: 'first\nsentence', range, map });
  });

  it('finds a line break in an image in an alt text', () => {
    expect(read('![the ![small  \nimage](x) end](u)')[0]).toEqual(['alt', 'the small\nimage end']);
  });
});

describe('the map', () => {
  it('covers the text and the markup between it', () => {
    const source = '# **un**believ&eacute; *it*';
    const [piece] = piecesOf(source);
    expect(piece && toParsedText(source, piece.units)).toEqual({
      text: 'unbelievé it',
      rawText: 'un**believ&eacute; *it',
      range: [4, 26],
      map: [2, 2, 2, 0, 6, 6, 8, 1, 1, 1, 1, 0, 2, 2],
    });
  });

  it('is left out when the text is what the file says', () => {
    expect(toParsedText('# one', piecesOf('# one')[0]?.units ?? [])).toEqual({ text: 'one', range: [2, 5] });
  });
});
