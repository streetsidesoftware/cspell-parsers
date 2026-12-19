import { describe, expect, it } from 'vitest';

import { caretText } from './caretText.ts';
import type { Annotation, CaretTextOptions } from './types.ts';

type Details = Partial<Omit<Annotation, 'range'>>;

describe('examples in format.md', () => {
  it('a Markdown file', () => {
    const source = lines(
      '# Totals',
      '',
      'Run `npm start` and say caf&eacute;',
      'twice. See the [guide](install.md).',
      '',
      '```ts',
      'let a = 1;',
      '```',
    );
    const annotations = [
      mark(source, 'Totals', 'text.heading.h1'),
      mark(source, 'Run ', 'text'),
      mark(source, 'npm start', 'code.inline'),
      mark(source, ' and say caf&eacute;\ntwice. See the ', 'text', {
        text: ' and say café\ntwice. See the ',
        map: [12, 12, 8, 1, 16, 16],
      }),
      mark(source, 'guide', 'text.link.text'),
      mark(source, 'install.md', 'url'),
      mark(source, '.', 'text', {}, source.indexOf(').')),
      mark(source, 'let a = 1;', 'code.block.content.ts', { attributes: { language: 'typescript' } }),
    ];
    expect(caretText(source, annotations)).toBe(
      lines(
        '> # Totals',
        '#   ^^^^^^ text.heading.h1',
        '>',
        '> Run `npm start` and say caf&eacute;',
        '# ^^^^ text',
        '#      ^^^^^^^^^ code.inline',
        '#                ^^^^^^^^^^^^^^^^^^^^ \\',
        '=                 and say café',
        '> twice. See the [guide](install.md).',
        '# ^^^^^^^^^^^^^^^ text',
        '#                 ^^^^^ text.link.text',
        '#                        ^^^^^^^^^^ url',
        '#                                   ^ text',
        '>',
        '> ```ts',
        '> let a = 1;',
        '# ^^^^^^^^^^ code.block.content.ts',
        '#            language: typescript',
        '> ```',
      ),
    );
  });

  it('two snapshots with a header', () => {
    const intro = '# Totals\n';
    const links = 'See the [guide](install.md).\n';
    const file = [
      caretText(intro, [mark(intro, 'Totals', 'text.heading.h1')], { header: 'fixtures/markdown/intro.md' }),
      caretText(links, [mark(links, 'guide', 'text.link.text')], { header: 'fixtures/markdown/links.md' }),
    ].join('\n');
    expect(file).toBe(
      lines(
        '// fixtures/markdown/intro.md',
        '> # Totals',
        '#   ^^^^^^ text.heading.h1',
        '',
        '// fixtures/markdown/links.md',
        '> See the [guide](install.md).',
        '#          ^^^^^ text.link.text',
      ),
    );
  });

  it('skipped quotes and an entity', () => {
    const source = "let s = 'caf&eacute;';";
    const string = mark(source, "'caf&eacute;'", 'string', { text: 'café', map: [1, 0, 3, 3, 8, 1, 1, 0] });
    expect(caretText(source, [string])).toBe(
      lines("> let s = 'caf&eacute;';", '#         -^^^^^^^^^^^- string', '=          café'),
    );
  });

  it('a doc comment', () => {
    const source = lines('/**', ' * one', ' * two', ' */');
    const comment: Annotation = {
      range: [0, source.length - 1],
      text: '\n one\n two\n',
      map: [3, 0, 1, 1, 2, 0, 5, 5, 2, 0, 5, 5, 3, 0],
      labels: ['comment.block.doc'],
    };
    const withoutDelimiters: Annotation = { ...comment, text: 'one\ntwo', map: [7, 0, 4, 4, 3, 0, 3, 3, 4, 0] };
    const expected = lines(
      '> /**',
      '# --- \\',
      '>  * one',
      '# ---^^^ \\',
      '>  * two',
      '# ---^^^ \\',
      '>  */',
      '# --- comment.block.doc',
    );
    expect(caretText(source, [withoutDelimiters])).toBe(expected);
    expect(caretText(source, [comment])).toBe(expected.replaceAll('---^^^', '--^^^^'));
  });

  it('a decoded escape', () => {
    const source = "const s = 'one\\ntwo';";
    const string = mark(source, "'one\\ntwo'", 'string', { text: 'one\ntwo', map: [1, 0, 3, 3, 2, 1, 3, 3, 1, 0] });
    expect(caretText(source, [string])).toBe(
      lines("> const s = 'one\\ntwo';", '#           -^^^^^^^^- string', '=            one\u240atwo'),
    );
  });

  it('two ranges that overlap', () => {
    const source = 'let total = 1;';
    expect(caretText(source, [mark(source, 'let total', 'declaration'), mark(source, 'total = 1', 'assignment')])).toBe(
      lines('> let total = 1;', '# ^^^^^^^^^ declaration', '#     ^^^^^^^^^ assignment'),
    );
  });

  it('an empty range where a parser inserts text', () => {
    const semicolon: Annotation = { range: [12, 12], text: ';', labels: ['semicolon.inserted'] };
    expect(caretText('return total', [semicolon])).toBe(
      lines('> return total', '#             ^ semicolon.inserted', '=             ;'),
    );
  });

  const say = 'Say caf&eacute;\ntwice.';

  it('a transform row only under the line that differs', () => {
    const text = mark(say, 'caf&eacute;\ntwice.', 'text', { text: 'café\ntwice.', map: [3, 3, 8, 1, 7, 7] });
    expect(caretText(say, [text])).toBe(
      lines('> Say caf&eacute;', '#     ^^^^^^^^^^^ \\', '=     café', '> twice.', '# ^^^^^^ text'),
    );
  });

  it('two lines joined into one transform row', () => {
    const text = mark(say, 'caf&eacute;\ntwice.', 'text', { text: 'cafétwice.', map: [3, 3, 8, 1, 1, 0, 6, 6] });
    expect(caretText(say, [text])).toBe(
      lines('> Say caf&eacute;', '#     ^^^^^^^^^^^ \\', '=     cafétwice.', '> twice.', '# ^^^^^^ text'),
    );
  });

  it.each([
    { name: 'a combining accent', text: 'cafe\u0301', shown: 'cafe\u25cc\u0301' },
    { name: 'a precomposed letter', text: 'caf\u00e9', shown: 'caf\u00e9' },
  ])('a LaTeX accent that becomes $name', ({ text, shown }) => {
    const source = "caf\\'{e}";
    expect(caretText(source, [mark(source, source, 'text', { text })])).toBe(
      lines("> caf\\'{e}", '# ^^^^^^^^ text', `= ${shown}`),
    );
  });
});

it('the example in README.md', () => {
  const source = "let s = 'caf&eacute;';\n";
  const annotations: Annotation[] = [
    { range: [0, 3], labels: ['storage.type'] },
    {
      range: [8, 21],
      text: 'café',
      map: [1, 0, 3, 3, 8, 1, 1, 0],
      labels: ['string'],
      attributes: { quote: 'single' },
    },
  ];
  expect(caretText(source, annotations, { header: 'example.ts' })).toBe(
    lines(
      '// example.ts',
      "> let s = 'caf&eacute;';",
      '# ^^^ storage.type',
      '#         -^^^^^^^^^^^- string',
      '#                       quote: single',
      '=          café',
    ),
  );
});

describe('source lines', () => {
  it.each([
    { name: 'an empty source', source: '', expected: '' },
    { name: 'no trailing line break', source: 'a\nb', expected: '> a\n> b\n' },
    { name: 'a trailing line break', source: 'a\nb\n', expected: '> a\n> b\n' },
    { name: 'only a line break', source: '\n', expected: '>\n' },
    { name: 'CRLF', source: 'a\r\n\r\nb\r\n', expected: '> a\n>\n> b\n' },
    { name: 'a lone CR', source: 'a\rb\r', expected: '> a\u240db\u240d\n' },
    { name: 'a CR before CRLF', source: 'a\r\r\nb', expected: '> a\u240d\n> b\n' },
    { name: 'trailing whitespace', source: 'a \t\u00a0\n  \nb', expected: '> a\n>\n> b\n' },
  ])('$name', ({ source, expected }) => {
    expect(caretText(source, [], { collapse: false })).toBe(expected);
  });
});

describe('columns', () => {
  it.each([
    { name: 'a tab at the start', before: '\t', shown: '    ' },
    { name: 'a tab at the next multiple of 4', before: 'ab\t', shown: 'ab  ' },
    { name: 'a tab on a multiple of 4', before: 'abcd\t', shown: 'abcd    ' },
    { name: 'a tab width of 2', before: 'a\t', shown: 'a ', options: { tabWidth: 2 } },
    { name: 'C0 controls and DEL', before: '\0\u001b\u007f', shown: '\u2400\u241b\u2421' },
    { name: 'NEL and line separators', before: '\u0085\u2028\u2029', shown: '\u2424\u2424\u2424' },
    { name: 'other C1 controls', before: '\u0080\u009f', shown: '\ufffd\ufffd' },
    { name: 'zero-width characters', before: 'a\u200b\u200d\ufe0f\ufeff', shown: 'a\u2b1a\u2b1a\u2b1a\u2b1a' },
    { name: 'a soft hyphen', before: 'a\u00adb', shown: 'a\u2027b' },
    { name: 'characters outside the BMP', before: '\u{1f600}\u{20000}', shown: '\u{1f600}\u{20000}' },
    { name: 'a wide character', before: '\u6f22', shown: '\u6f22' },
  ])('$name', ({ before, shown, options }) => {
    const source = `${before}x`;
    expect(caretText(source, [mark(source, 'x', 'label')], options)).toBe(
      lines(`> ${shown}x`, `# ${' '.repeat([...shown].length)}^ label`),
    );
  });

  it('gives a combining mark one column, its placeholder included', () => {
    const source = 'e\u0301x';
    const annotations = [mark(source, '\u0301', 'accent'), mark(source, 'x', 'letter')];
    expect(caretText(source, annotations)).toBe(lines('> e\u25cc\u0301x', '#  ^ accent', '#   ^ letter'));
  });

  it('marks every column of an expanded tab, and one for a surrogate pair', () => {
    const source = '\t\u{1f600}';
    expect(caretText(source, [mark(source, source, 'all')])).toBe(lines('>     \u{1f600}', '# ^^^^^ all'));
  });

  it('marks trailing whitespace that is trimmed from the source line', () => {
    expect(caretText('a  ', [{ range: [1, 3], labels: ['space'] }])).toBe(lines('> a', '#  ^^ space'));
  });
});

describe('replacements', () => {
  it('shows what the map returns, and the standard replacement otherwise', () => {
    const replacements = new Map([
      ['\u00a0', '\u237d'],
      ['\u200b', '<0>'],
      ['\t', '\u2192'],
    ]);
    const source = '\ta\u00a0b\u200b\u200dx';
    expect(caretText(source, [mark(source, 'x', 'a\u00a0b')], { replacements })).toBe(
      lines('> \u2192a\u237db<0>\u2b1ax', '#         ^ a\u237db'),
    );
  });

  it('keeps the placeholder of a replaced combining mark', () => {
    const replacements = new Map([['\u0301', '\u00b4']]);
    expect(caretText('e\u0301', [], { replacements })).toBe('> e\u25cc\u00b4\n');
  });
});

describe('caret rows', () => {
  it.each([
    { name: 'at the start', source: 'ab\n\ncd\n', at: 0, expected: ['> ab', '# ^ here', '>', '> cd'] },
    { name: 'inside a line', source: 'ab\n\ncd\n', at: 1, expected: ['> ab', '#  ^ here', '>', '> cd'] },
    { name: 'at the end of a line', source: 'ab\n\ncd\n', at: 2, expected: ['> ab', '#   ^ here', '>', '> cd'] },
    { name: 'on an empty line', source: 'ab\n\ncd\n', at: 3, expected: ['> ab', '>', '# ^ here', '> cd'] },
    { name: 'at the end of the last line', source: 'ab\n\ncd\n', at: 6, expected: ['> ab', '>', '> cd', '#   ^ here'] },
    { name: 'after a trailing break', source: 'ab\n\ncd\n', at: 7, expected: ['> ab', '>', '> cd', '#   ^ here'] },
    { name: 'before a CRLF', source: 'ab\r\ncd', at: 2, expected: ['> ab', '#   ^ here', '> cd'] },
    { name: 'after trimmed whitespace', source: 'ab  ', at: 4, expected: ['> ab', '#     ^ here'] },
  ])('shows an empty range $name', ({ source, at, expected }) => {
    expect(caretText(source, [{ range: [at, at], labels: ['here'] }])).toBe(lines(...expected));
  });

  it('shows nothing for an annotation on an empty source', () => {
    expect(caretText('', [{ range: [0, 0], labels: ['here'] }])).toBe('');
  });

  it('shows a range of only line breaks as an empty range', () => {
    expect(caretText('ab\r\n\r\ncd', [{ range: [2, 6], labels: ['newline'] }])).toBe(
      lines('> ab', '#   ^ newline', '>', '> cd'),
    );
  });

  it.each<{ name: string; annotation: Annotation; expected: string[] }>([
    {
      name: 'a range of only the CR',
      annotation: { range: [2, 3], labels: ['x'] },
      expected: ['> ab', '#   ^ x', '>', '> cd'],
    },
    {
      name: 'a range that ends after the CR of an empty line',
      annotation: { range: [1, 5], labels: ['x'], attributes: { name: 'value' } },
      expected: ['> ab', '#  ^ x', '#    name: value', '>', '> cd'],
    },
  ])('ends before a CRLF that the range splits: $name', ({ annotation, expected }) => {
    expect(caretText('ab\r\n\r\ncd', [annotation])).toBe(lines(...expected));
  });

  it('gives an empty line inside a range no row', () => {
    const source = 'ab\n\ncd\n';
    expect(caretText(source, [mark(source, 'b\n\ncd\n', 'text')])).toBe(
      lines('> ab', '#  ^ \\', '>', '> cd', '# ^^ text'),
    );
  });

  it('starts on the next line when the range starts with a line break', () => {
    const source = 'ab\ncd';
    expect(caretText(source, [mark(source, '\ncd', 'text')])).toBe(lines('> ab', '> cd', '# ^^ text'));
  });

  it('continues overlapping ranges in the order given', () => {
    const source = 'abc\ndef\nghi';
    const annotations = [mark(source, 'bc\ndef\ng', 'outer'), mark(source, 'c\nd', 'inner'), mark(source, 'e', 'e')];
    expect(caretText(source, annotations)).toBe(
      lines('> abc', '#  ^^ \\', '#   ^ \\', '> def', '# ^^^ \\', '# ^ inner', '#  ^ e', '> ghi', '# ^ outer'),
    );
  });

  it('keeps the given order on a line', () => {
    const annotations = [
      { range: [1, 2], labels: ['b'] },
      { range: [0, 1], labels: ['a'] },
    ] satisfies Annotation[];
    expect(caretText('ab', annotations)).toBe(lines('> ab', '#  ^ b', '# ^ a'));
  });

  it('marks lines of only skipped characters with dashes', () => {
    const source = '"""\nab\n"""';
    const string = mark(source, source, 'string', { text: 'ab', map: [4, 0, 2, 2, 4, 0] });
    expect(caretText(source, [string])).toBe(lines('> """', '# --- \\', '> ab', '# ^^ \\', '> """', '# --- string'));
  });

  it('does not count inserted text as an emitted character', () => {
    const annotation: Annotation = { range: [0, 3], text: 'xab', map: [0, 1, 1, 0, 2, 2], labels: ['text'] };
    expect(caretText('"ab', [annotation])).toBe(lines('> "ab', '# -^^ text', '=  xab'));
  });

  it('marks everything as skipped when nothing is emitted', () => {
    expect(caretText('abc', [{ range: [0, 3], text: '', labels: ['ignored'] }])).toBe(lines('> abc', '# --- ignored'));
  });

  it('marks characters dropped in the middle with carets', () => {
    const annotation: Annotation = { range: [0, 3], text: 'ac', map: [1, 1, 1, 0, 1, 1], labels: ['text'] };
    expect(caretText('abc', [annotation])).toBe(lines('> abc', '# ^^^ text', '= ac'));
  });
});

describe('transform rows', () => {
  it('writes no row for text that equals its source', () => {
    const expected = lines('> ab', '# ^^ \\', '>', '> cd', '# ^^ text');
    const source = 'ab\n\ncd\n';
    expect(caretText(source, [mark(source, source, 'text', { text: source })])).toBe(expected);
    expect(caretText(source, [mark(source, source, 'text')])).toBe(expected);
  });

  it('writes a row for a pair of equal lengths that changes the text', () => {
    expect(caretText('abc', [{ range: [0, 3], text: 'ABC', labels: ['text'] }])).toBe(
      lines('> abc', '# ^^^ text', '= ABC'),
    );
  });

  it('copies the rest of the range when the map leaves out its last pair', () => {
    const source = '&amp;\nb&';
    const annotation = mark(source, source, 'text', { text: '&\nb&', map: [5, 1] });
    expect(caretText(source, [annotation])).toBe(lines('> &amp;', '# ^^^^^ \\', '= &', '> b&', '# ^^ text'));
  });

  it('does not split a pair marked as changed', () => {
    const source = 'ab\ncd';
    const details = { text: 'AB\nCD', map: [5, 5] };
    const split = mark(source, source, 'text', details);
    const whole = mark(source, source, 'text', { ...details, map: [0, 0, 5, 5] });
    expect(caretText(source, [split])).toBe(lines('> ab', '# ^^ \\', '= AB', '> cd', '# ^^ text', '= CD'));
    expect(caretText(source, [whole])).toBe(lines('> ab', '# ^^ \\', '= AB\u240aCD', '> cd', '# ^^ text'));
  });

  it('shows every line break of text from one source line', () => {
    const source = 'x = "a\\nb"';
    const string = mark(source, '"a\\nb"', 'string', { text: 'a\nB\n', map: [1, 0, 1, 1, 2, 1, 1, 2, 1, 0] });
    expect(caretText(source, [string])).toBe(lines('> x = "a\\nb"', '#     -^^^^- string', '=      a\u240aB\u240a'));
  });

  it('follows the attribute rows', () => {
    const annotation: Annotation = { range: [0, 1], text: 'A', labels: ['x'], attributes: { name: 'value' } };
    expect(caretText('a', [annotation])).toBe(lines('> a', '# ^ x', '#   name: value', '= A'));
  });

  it('renders its text like a source line', () => {
    const annotation: Annotation = { range: [1, 2], text: 'a\tb\u200b ', labels: ['text'] };
    expect(caretText('xy', [annotation])).toBe(lines('> xy', '#  ^ text', '=  a  b\u2b1a'));
  });

  it('waits for a line with a caret when the text starts on skipped characters', () => {
    const source = 'x = "\nfoo"';
    const string = mark(source, '"\nfoo"', 'string', { text: ' foo', map: [1, 0, 1, 1, 3, 3, 1, 0] });
    expect(caretText(source, [string])).toBe(lines('> x = "', '#     - \\', '> foo"', '# ^^^- string', '=  foo'));
  });

  it('waits for a line with a caret when the range starts with a line break', () => {
    const source = 'ab\ncd';
    const text = mark(source, '\ncd', 'text', { text: ' cd', map: [1, 1, 2, 2] });
    expect(caretText(source, [text])).toBe(lines('> ab', '> cd', '# ^^ text', '=  cd'));
  });

  it.each<{ name: string; source: string; text: string; map?: number[]; expected: string[] }>([
    {
      name: 'shows a decoded CRLF as two symbols',
      source: 'a\\r\\nb',
      text: 'a\r\nb',
      map: [1, 1, 4, 2, 1, 1],
      expected: ['> a\\r\\nb', '# ^^^^^^ x', '= a\u240d\u240ab'],
    },
    {
      name: 'does not split at a break that the source has no break for, before a continued line',
      source: 'one\\n\\\ntwo',
      text: 'one\ntwo',
      map: [3, 3, 2, 1, 2, 0, 3, 3],
      expected: ['> one\\n\\', '# ^^^^^- \\', '= one\u240atwo', '> two', '# ^^^ x'],
    },
    {
      name: 'does not split at a break that comes from the middle of a later line',
      source: 'a\nb<br>c',
      text: 'a b\nc',
      map: [1, 1, 1, 1, 1, 1, 4, 1, 1, 1],
      expected: ['> a', '# ^ \\', '= a b\u240ac', '> b<br>c', '# ^^^^^^ x'],
    },
    {
      name: 'does not split at a break whose pair adds text after it',
      source: 'ab\ncd',
      text: 'ab\n  cd',
      map: [2, 2, 1, 3, 2, 2],
      expected: ['> ab', '# ^^ \\', '= ab\u240a  cd', '> cd', '# ^^ x'],
    },
    {
      name: 'shows a doubled line break',
      source: 'a\nb',
      text: 'a\n\nb',
      map: [1, 1, 1, 2, 1, 1],
      expected: ['> a', '# ^ \\', '= a\u240a', '> b', '# ^ x'],
    },
    {
      name: 'does not show CRLF that becomes LF',
      source: 'a\r\nb\r\n',
      text: 'a\nb\n',
      map: [1, 1, 2, 1, 1, 1, 2, 1],
      expected: ['> a', '# ^ \\', '> b', '# ^ x'],
    },
    {
      name: 'does not show the final line break of text without a map',
      source: 'a&amp;b\n',
      text: 'a&b\n',
      expected: ['> a&amp;b', '# ^^^^^^^ x', '= a&b'],
    },
    {
      name: 'shows a final line break that the source does not have',
      source: 'one',
      text: 'one\n',
      map: [3, 3, 0, 1],
      expected: ['> one', '# ^^^ x', '= one\u240a'],
    },
    {
      name: 'shows a hard break without its backslash',
      source: 'one\\\ntwo',
      text: 'one\ntwo',
      map: [3, 3, 2, 1, 3, 3],
      expected: ['> one\\', '# ^^^^ \\', '= one', '> two', '# ^^^ x'],
    },
    {
      name: 'does not show a hard break without its trailing spaces',
      source: 'one  \ntwo',
      text: 'one\ntwo',
      map: [3, 3, 3, 1, 3, 3],
      expected: ['> one', '# ^^^^^ \\', '> two', '# ^^^ x'],
    },
    {
      name: 'does not show indentation dropped together with the line break',
      source: 'a\n  b',
      text: 'a\nb',
      map: [1, 1, 3, 1, 1, 1],
      expected: ['> a', '# ^ \\', '>   b', '# ^^^ x'],
    },
    {
      name: 'does not show some of the trailing spaces dropped without a map',
      source: 'a  \n',
      text: 'a \n',
      expected: ['> a', '# ^^^ x'],
    },
    {
      name: 'does not show a trailing space added without a map',
      source: 'a\n',
      text: 'a \n',
      expected: ['> a', '# ^ x'],
    },
    {
      name: 'does not show some of the trailing spaces dropped together with the line break',
      source: 'a  \nb',
      text: 'a \nb',
      map: [1, 1, 3, 2, 1, 1],
      expected: ['> a', '# ^^^ \\', '> b', '# ^ x'],
    },
    {
      name: 'does not show text dropped before trailing spaces that change',
      source: 'a-  \n',
      text: 'a \n',
      map: [1, 1, 1, 0, 3, 2],
      expected: ['> a-', '# ^^^^ x'],
    },
    {
      name: 'marks text dropped before a CRLF that becomes LF as skipped',
      source: 'foo<!--c-->\r\n> bar',
      text: 'foo\nbar',
      map: [3, 3, 8, 0, 2, 1, 2, 0, 3, 3],
      expected: ['> foo<!--c-->', '# ^^^-------- \\', '> > bar', '# --^^^ x'],
    },
    {
      name: 'shows a final line break when the source has one only in the middle',
      source: 'a\nb',
      text: 'a\n',
      expected: ['> a', '# ^ \\', '= a\u240a', '> b', '# ^ x'],
    },
    {
      name: 'does not show trailing spaces dropped without a map',
      source: 'one  \n',
      text: 'one\n',
      expected: ['> one', '# ^^^^^ x'],
    },
    {
      name: 'shows spaces dropped between words without a map',
      source: 'a  b\n',
      text: 'a b\n',
      expected: ['> a  b', '# ^^^^ x', '= a b'],
    },
    {
      name: 'does not show a line that keeps its trailing spaces in a pair marked as changed',
      source: 'one  \n',
      text: 'one  \n',
      map: [0, 0, 6, 6],
      expected: ['> one', '# ^^^^^ x'],
    },
    {
      name: 'shows text dropped before a pair that holds the end of the line',
      source: 'a-b&\nc',
      text: 'ab+\nc',
      map: [1, 1, 1, 0, 3, 3, 1, 1],
      expected: ['> a-b&', '# ^^^^ \\', '= ab+', '> c', '# ^ x'],
    },
    {
      name: 'shows a dropped character before an unchanged pair marked as changed',
      source: 'a-b\nc',
      text: 'ab\nc',
      map: [1, 1, 1, 0, 0, 0, 2, 2, 1, 1],
      expected: ['> a-b', '# ^^^ \\', '= ab', '> c', '# ^ x'],
    },
    {
      name: 'marks text dropped next to a line break as skipped',
      source: 'foo<!--c-->\n> bar',
      text: 'foo\nbar',
      map: [3, 3, 8, 0, 1, 1, 2, 0, 3, 3],
      expected: ['> foo<!--c-->', '# ^^^-------- \\', '> > bar', '# --^^^ x'],
    },
  ])('$name', ({ source, text, map, expected }) => {
    expect(caretText(source, [mark(source, source, 'x', { text, map })])).toBe(lines(...expected));
  });

  it.each([
    { name: 'form feed', char: '\f', shown: '\u240c' },
    { name: 'vertical tab', char: '\v', shown: '\u240b' },
    { name: 'NEL', char: '\u0085', shown: '\u2424' },
    { name: 'line separator', char: '\u2028', shown: '\u2424' },
    { name: 'byte order mark', char: '\ufeff', shown: '\u2b1a' },
  ])('shows a $name dropped or added before a line break', ({ char, shown }) => {
    const changeText = (source: string, text: string) => caretText(source, [mark(source, source, 'x', { text })]);
    expect(changeText(`a${char}\r\n`, 'a\n')).toBe(lines(`> a${shown}`, '# ^^ x', '= a'));
    expect(changeText('a\n', `a${char}\n`)).toBe(lines('> a', '# ^ x', `= a${shown}`));
  });

  it('shows a lone CR dropped before a line break', () => {
    const source = 'a\r\r\n';
    expect(caretText(source, [mark(source, source, 'x', { text: 'a\n' })])).toBe(lines('> a\u240d', '# ^^ x', '= a'));
  });

  it.each([
    { name: 'space', char: ' ' },
    { name: 'tab', char: '\t' },
    { name: 'no-break space', char: '\u00a0' },
  ])('does not show a $name dropped or added before a line break', ({ char }) => {
    const rowsOf = (source: string, text: string) =>
      caretText(source, [mark(source, source, 'x', { text })]).match(/^=.*/gm);
    expect(rowsOf(`a${char}\r\n`, 'a\n')).toBeNull();
    expect(rowsOf('a\n', `a${char}\n`)).toBeNull();
  });

  it('gives a line break that becomes a space a bare row', () => {
    expect(caretText('ab\ncd', [mark('ab\ncd', '\n', 'x', { text: ' ' })])).toBe(lines('> ab', '#   ^ x', '=', '> cd'));
  });

  it('stands under the first mark when nothing in the range is emitted', () => {
    const annotation: Annotation = { range: [1, 3], text: ';', map: [0, 1, 2, 0], labels: ['text'] };
    expect(caretText('abc', [annotation])).toBe(lines('> abc', '#  -- text', '=  ;'));
  });
});

describe('labels and attributes', () => {
  it('writes labels and attributes in the order given', () => {
    const annotation: Annotation = { range: [1, 2], labels: ['b', 'a'], attributes: { z: '1', a: '2' } };
    expect(caretText('xy', [annotation])).toBe(lines('> xy', '#  ^ b a', '#    z: 1', '#    a: 2'));
  });

  it('ends the row after the marks without labels', () => {
    const annotation: Annotation = { range: [0, 2], labels: [], attributes: { name: 'value' } };
    expect(caretText('ab', [annotation])).toBe(lines('> ab', '# ^^', '#    name: value'));
  });

  it('writes labels and attributes only on the last line of a range', () => {
    const annotation: Annotation = { range: [0, 3], labels: ['x'], attributes: { name: 'value' } };
    expect(caretText('a\nb', [annotation])).toBe(lines('> a', '# ^ \\', '> b', '# ^ x', '#   name: value'));
  });

  it('renders them like a source line, with line breaks replaced too', () => {
    const annotation: Annotation = {
      range: [0, 1],
      labels: ['a\tb', 'e\u0301'],
      attributes: { text: 'a\r\n\tb\u200b ', empty: '' },
    };
    expect(caretText('x', [annotation])).toBe(
      lines('> x', '# ^ a   b e\u25cc\u0301', '#   text: a\u240d\u240a b\u2b1a', '#   empty:'),
    );
  });
});

describe('collapsing', () => {
  const source = lines('1', '2', '3', '4', '5', '6', '7', '8', '9');

  it.each<{ name: string; at: string[]; options?: CaretTextOptions; expected: string[] }>([
    { name: 'a source without annotations', at: [], expected: ['@@ 9 lines @@'] },
    {
      name: 'the start and the end',
      at: ['5'],
      expected: ['@@ 3 lines @@', '> 4', '> 5', '# ^ x', '> 6', '@@ 3 lines @@'],
    },
    {
      name: 'nothing for runs of one line',
      at: ['3', '7'],
      expected: ['> 1', '> 2', '> 3', '# ^ x', '> 4', '> 5', '> 6', '> 7', '# ^ x', '> 8', '> 9'],
    },
    {
      name: 'a run of two lines between annotations',
      at: ['2', '7'],
      expected: ['> 1', '> 2', '# ^ x', '> 3', '@@ 2 lines @@', '> 6', '> 7', '# ^ x', '> 8', '> 9'],
    },
    {
      name: 'without context',
      at: ['3', '5'],
      options: { contextLines: 0 },
      expected: ['@@ 2 lines @@', '> 3', '# ^ x', '> 4', '> 5', '# ^ x', '@@ 4 lines @@'],
    },
    {
      name: 'with more context',
      at: ['5'],
      options: { contextLines: 2 },
      expected: ['@@ 2 lines @@', '> 3', '> 4', '> 5', '# ^ x', '> 6', '> 7', '@@ 2 lines @@'],
    },
    {
      name: 'nothing when disabled',
      at: ['5'],
      options: { collapse: false },
      expected: ['> 1', '> 2', '> 3', '> 4', '> 5', '# ^ x', '> 6', '> 7', '> 8', '> 9'],
    },
  ])('omits $name', ({ at, options, expected }) => {
    const annotations = at.map((text) => mark(source, text, 'x'));
    expect(caretText(source, annotations, options)).toBe(lines(...expected));
  });
});

describe('omitted lines before', () => {
  it.each<{ name: string; options: CaretTextOptions; expected: string[] }>([
    { name: 'nothing by default', options: {}, expected: ['> a', '> b', '# ^ x'] },
    { name: 'a marker', options: { omittedLinesBefore: 19 }, expected: ['@@ 19 lines @@', '> a', '> b', '# ^ x'] },
    {
      name: 'a marker for a single line',
      options: { omittedLinesBefore: 1 },
      expected: ['@@ 1 line @@', '> a', '> b', '# ^ x'],
    },
    {
      name: 'a marker when collapsing is disabled',
      options: { omittedLinesBefore: 3, collapse: false },
      expected: ['@@ 3 lines @@', '> a', '> b', '# ^ x'],
    },
    {
      name: 'one marker with a collapsed line',
      options: { omittedLinesBefore: 3, contextLines: 0 },
      expected: ['@@ 4 lines @@', '> b', '# ^ x'],
    },
  ])('writes $name', ({ options, expected }) => {
    expect(caretText('a\nb', [mark('a\nb', 'b', 'x')], options)).toBe(lines(...expected));
  });

  it('writes a marker before an empty source', () => {
    expect(caretText('', [], { omittedLinesBefore: 4 })).toBe('@@ 4 lines @@\n');
  });
});

describe('header', () => {
  it.each([
    { name: 'several lines', header: 'a.md\n\n  indented ', expected: '// a.md\n//\n//   indented\n> x\n' },
    { name: 'a trailing line break', header: 'a.md\n', expected: '// a.md\n> x\n' },
    { name: 'an empty header', header: '', expected: '> x\n' },
  ])('writes $name', ({ header, expected }) => {
    expect(caretText('x', [], { header })).toBe(expected);
  });
});

function lines(...content: string[]): string {
  return content.map((line) => line + '\n').join('');
}

/** An annotation on the first place `text` occurs in the source, from `after`. */
function mark(source: string, text: string, label: string, details: Details = {}, after = 0): Annotation {
  const start = source.indexOf(text, after);
  return { range: [start, start + text.length], labels: [label], ...details };
}

// cspell:ignore cafétwice nghi precomposed
