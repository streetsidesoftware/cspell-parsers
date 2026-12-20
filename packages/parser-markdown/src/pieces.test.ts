import { describe, expect, it } from 'vitest';

import { collectPieces } from './pieces.ts';
import { parseMarkdown } from './satteri/index.ts';
import { textOf, toParsedText } from './sourceText.ts';

function piecesOf(source: string) {
  return [...collectPieces(source, parseMarkdown(source))];
}

/** Each piece as its kind and clean text. */
function read(source: string): string[] {
  return piecesOf(source).map((piece) => `${piece.kind}: ${textOf(piece.units)}`);
}

/** The part of the file that each piece covers. */
function rangesOf(source: string): string[] {
  return piecesOf(source).map((piece) => source.slice(...(toParsedText(source, piece.units)?.range ?? [])));
}

describe('text', () => {
  it.each([
    ['**un**believable', ['un', 'believable']],
    ['***un**believ*able', ['un', 'believ', 'able']],
    ['~~one~~ two', ['one', ' two']],
    ['# A **bold** heading #', ['A ', 'bold', ' heading']],
    ['A heading\n===', ['A heading']],
    ['> one\n> two\nthree', ['one', 'two', 'three']],
    ['> - one\n>   two', ['one', 'two']],
    ['one  \ntwo\\\nthree', ['one', 'two', 'three']],
    ['one\r\n  two\rthree', ['one', 'two', 'three']],
    ['caf&eacute;s &#x41;&#66; &nope; R&D', ['caf', 'é', 's ', 'A', 'B', ' &nope; R&D']],
    [String.raw`\*not\* bold \a`, [String.raw`*not* bold \a`]],
    ['| a | b \\| c |\n|---|---|\n| d | e |', ['a', 'b | c', 'd', 'e']],
    ['word[^key].\n\n[^key]: The note\n  goes on.', ['word', '.', 'The note', 'goes on.']],
  ])('%j is split into %j', (source, texts) => {
    expect(read(source)).toEqual(texts.map((text) => `text: ${text}`));
  });

  it.each([
    ['**un**believable', ['**un**', 'believable']],
    ['un*believ*~~able~~', ['un', '*believ*', '~~able~~']],
    ['***a** b*c', ['***a**', ' b*', 'c']],
    ['__*a*__ b', ['__*a*__', ' b']],
    ['**a *b* c**', ['**a ', '*b*', ' c**']],
    ['**caf&eacute;** s', ['**caf', '&eacute;**', ' s']],
    ['> **one\n> two**', ['**one', 'two**']],
    ['[**a**](u)', ['**a**', 'u']],
  ])('%j has the ranges %j, so the markers are part of the text they format', (source, ranges) => {
    expect(rangesOf(source)).toEqual(ranges);
  });

  it.each([
    ['**[a](u)**', ['a', 'u']],
    ['**`a`**', ['a']],
    ['**![a](u)**', ['a', 'u']],
    ['**&nbsp;a**', ['a**']],
  ])('%j has the ranges %j, since other Markdown is between the marker and the text', (source, ranges) => {
    expect(rangesOf(source)).toEqual(ranges);
  });
});

describe('code, math, and front matter', () => {
  it.each([
    ['``a`b``', 'inlineCode: a`b'],
    ['| `x\\|y` |\n|---|', 'inlineCode: x|y'],
    ['`x\\|y`', 'inlineCode: x\\|y'],
    ['```\none\n  two\n```', 'code: one\n  two'],
    ['> ```\n> one\n>\n>   two\n> ```', 'code: one\n\n  two'],
    ['- ~~~\n  one\n    two\n  ~~~', 'code: one\n  two'],
    ['```\nnever closed', 'code: never closed'],
    ['    one\n      two', 'code: one\n  two'],
    ['>\t\tone', 'code:   one'],
    ['> > ```\n> > > one\n> > ```', 'code: > one'],
    ['$x^2$', 'inlineMath: x^2'],
    ['> $$\n> E=mc\n> $$', 'math: E=mc'],
    ['---\ntitle: one\n---', 'frontMatter: title: one'],
    ['+++\ntitle = "one"\n+++', 'frontMatter: title = "one"'],
    ['> <div>\n> one\n> </div>', 'html: <div>\none\n</div>'],
  ])('%j has %j', (source, expected) => {
    expect(read(source)).toEqual([expected]);
  });

  it('splits inline code at a line break', () => {
    expect(read('> `one\n> two`')).toEqual(['inlineCode: one', 'inlineCode: two']);
  });

  it('keeps what follows the language of a code block', () => {
    expect(read('```ts title="a b" {1}\nx\n```')).toEqual(['codeMeta: title="a b" {1}', 'code: x']);
  });
});

describe('links and images', () => {
  it.each([
    ['[guide](</a b> "The \\"title\\"")', ['text: guide', 'url: /a b', 'title: The "title"']],
    ["> [guide](\n> /url\n> 'one\n> two')", ['text: guide', 'url: /url', 'title: one', 'title: two']],
    ['[a [b] c](/u(r)l&amp;)', ['text: a [b] c', 'url: /u(r)l&']],
    ['[](/url)', ['url: /url']],
    ['[parser](x)s are', ['text: parser', 'url: x', 'text: s are']],
    ['one[`two`](x)three', ['text: one', 'inlineCode: two', 'url: x', 'text: three']],
    ['[![alt](i "t")](u)', ['alt: alt', 'url: i', 'title: t', 'url: u']],
    ['![a **b** &amp;](u (t))', ['alt: a **b** ', 'alt: &', 'url: u', 'title: t']],
    ['> ![one\n> two](u)', ['alt: one', 'alt: two', 'url: u']],
    ['![one [two] three](u)', ['alt: one [two] three', 'url: u']],
    [String.raw`[guide](C:\docs\ "The title")`, ['text: guide', String.raw`url: C:\docs\ `.trim(), 'title: The title']],
    ['[guide]: C:\\docs\\\n"The title"', [String.raw`url: C:\docs\ `.trim(), 'title: The title']],
    ['<https://a.b> www.c.d e@f.gh', ['url: https://a.b', 'url: www.c.d', 'url: e@f.gh']],
  ])('%j', (source, expected) => {
    expect(read(source)).toEqual(expected);
  });

  it('finds the address and title of a reference on their own line, once', () => {
    const source = '[guide][1] and ![the map][1]\n\n> [1]:\n>   /url\n>   "The title"';
    expect(read(source)).toEqual(['text: guide', 'text:  and ', 'alt: the map', 'url: /url', 'title: The title']);
  });
});

describe('the map', () => {
  it('covers an HTML entity, which touches the pieces next to it', () => {
    const source = '# caf&eacute;s';
    expect(piecesOf(source).map((piece) => toParsedText(source, piece.units))).toEqual([
      { text: 'caf', range: [2, 5] },
      { text: 'é', rawText: '&eacute;', range: [5, 13], map: [8, 1] },
      { text: 's', range: [13, 14] },
    ]);
  });

  it('leaves a gap for an entity that is only white space', () => {
    const source = 'a&nbsp;b';
    expect(piecesOf(source).map((piece) => toParsedText(source, piece.units))).toEqual([
      { text: 'a', range: [0, 1] },
      { text: 'b', range: [7, 8] },
    ]);
  });

  it('ends before a closing marker, so a mistake is reported without it', () => {
    const source = '**un**believable';
    expect(piecesOf(source).map((piece) => toParsedText(source, piece.units))).toEqual([
      { text: 'un', rawText: '**un**', range: [0, 6], map: [2, 0, 2, 2] },
      { text: 'believable', range: [6, 16] },
    ]);
  });

  it('covers an escape', () => {
    const source = String.raw`one \* two`;
    const [piece] = piecesOf(source);
    expect(piece && toParsedText(source, piece.units)).toEqual({
      text: 'one * two',
      rawText: source,
      range: [0, 10],
      map: [4, 4, 2, 1, 4, 4],
    });
  });

  it('skips the quote markers in a code block', () => {
    const source = '> ```\n> one\n> two\n> ```';
    const [piece] = piecesOf(source);
    expect(piece && toParsedText(source, piece.units)).toEqual({
      text: 'one\ntwo',
      rawText: 'one\n> two',
      range: [8, 17],
      map: [4, 4, 2, 0, 3, 3],
    });
  });

  it('is left out when the text is what the file says', () => {
    expect(toParsedText('# one', piecesOf('# one')[0]?.units ?? [])).toEqual({ text: 'one', range: [2, 5] });
  });
});
