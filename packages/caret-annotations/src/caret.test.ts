import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';
import { unindent } from '@streetsidesoftware/unindent';

import { caret } from './caret.ts';
import type { Annotation, CaretOptions } from './types.ts';

type Details = Partial<Omit<Annotation, 'range'>>;

describe('examples in format.md', () => {
  test('a Markdown file', () => {
    const source = unindent`\
      # Totals

      Run \`npm start\` and say caf&eacute;
      twice. See the [guide](install.md).

      \`\`\`ts
      let a = 1;
      \`\`\`
    `;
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
    assert.equal(
      caret(source, annotations),
      unindent`\
        > # Totals
        #   ^^^^^^ text.heading.h1
        >
        > Run \`npm start\` and say caf&eacute;
        # ^^^^ text
        #      ^^^^^^^^^ code.inline
        #                ^^^^^^^^^^^^^^^^^^^^ \\
        =                 and say café
        > twice. See the [guide](install.md).
        # ^^^^^^^^^^^^^^^ text
        #                 ^^^^^ text.link.text
        #                        ^^^^^^^^^^ url
        #                                   ^ text
        >
        > \`\`\`ts
        > let a = 1;
        # ^^^^^^^^^^ code.block.content.ts
        #            language: typescript
        > \`\`\`
      `,
    );
  });

  test('front matter', () => {
    const source = '# Totals\n';
    const frontMatter = 'source: fixtures/markdown/intro.md\nfileType: markdown';
    assert.equal(
      caret(source, [mark(source, 'Totals', 'text.heading.h1')], { frontMatter }),
      unindent`\
        ---
        source: fixtures/markdown/intro.md
        fileType: markdown
        ---
        > # Totals
        #   ^^^^^^ text.heading.h1
      `,
    );
  });

  test('two segments with a header', () => {
    const intro = '# Totals\n';
    const links = 'See the [guide](install.md).\n';
    const file = [
      caret(intro, [mark(intro, 'Totals', 'text.heading.h1')], { header: 'docs/intro.md' }),
      caret(links, [mark(links, 'guide', 'text.link.text')], { header: 'docs/links.md' }),
    ].join('\n');
    assert.equal(
      file,
      unindent`\
        // docs/intro.md
        > # Totals
        #   ^^^^^^ text.heading.h1

        // docs/links.md
        > See the [guide](install.md).
        #          ^^^^^ text.link.text
      `,
    );
  });

  test('three segments with front matter', () => {
    const intro = '# Totals\n';
    const end = 'Two files.\n';
    const links = 'See the [guide](install.md).\n';
    const file = [
      caret(intro, [mark(intro, 'Totals', 'text.heading.h1')], {
        frontMatter: 'source: docs/intro.md',
        header: 'The title',
      }),
      caret(end, [mark(end, 'Two files.', 'text')], {
        frontMatter: 'source: docs/intro.md',
        header: 'The end of the file',
        omittedLinesBefore: 40,
      }),
      caret(links, [mark(links, 'guide', 'text.link.text')], { frontMatter: 'source: docs/links.md' }),
    ].join('\n');
    assert.equal(
      file,
      unindent`\
        ---
        source: docs/intro.md
        ---
        // The title
        > # Totals
        #   ^^^^^^ text.heading.h1

        ---
        source: docs/intro.md
        ---
        // The end of the file
        @@ 40 lines @@
        > Two files.
        # ^^^^^^^^^^ text

        ---
        source: docs/links.md
        ---
        > See the [guide](install.md).
        #          ^^^^^ text.link.text
      `,
    );
  });

  test('skipped quotes and an entity', () => {
    const source = "let s = 'caf&eacute;';";
    const string = mark(source, "'caf&eacute;'", 'string', { text: 'café', map: [1, 0, 3, 3, 8, 1, 1, 0] });
    assert.equal(
      caret(source, [string]),
      unindent`\
        > let s = 'caf&eacute;';
        #         -^^^^^^^^^^^- string
        =          café
      `,
    );
  });

  test('a doc comment', () => {
    const source = unindent`\
      /**
       * one
       * two
       */
    `;
    const comment: Annotation = {
      range: [0, source.length - 1],
      text: '\n one\n two\n',
      map: [3, 0, 1, 1, 2, 0, 5, 5, 2, 0, 5, 5, 3, 0],
      labels: ['comment.block.doc'],
    };
    const withoutDelimiters: Annotation = { ...comment, text: 'one\ntwo', map: [7, 0, 4, 4, 3, 0, 3, 3, 4, 0] };
    const expected = unindent`\
      > /**
      # --- \\
      >  * one
      # ---^^^ \\
      >  * two
      # ---^^^ \\
      >  */
      # --- comment.block.doc
    `;
    assert.equal(caret(source, [withoutDelimiters]), expected);
    assert.equal(caret(source, [comment]), expected.replaceAll('---^^^', '--^^^^'));
  });

  test('a decoded escape', () => {
    const source = "const s = 'one\\ntwo';";
    const string = mark(source, "'one\\ntwo'", 'string', { text: 'one\ntwo', map: [1, 0, 3, 3, 2, 1, 3, 3, 1, 0] });
    assert.equal(
      caret(source, [string]),
      unindent`\
        > const s = 'one\\ntwo';
        #           -^^^^^^^^- string
        =            one\u240atwo
      `,
    );
  });

  test('two ranges that overlap', () => {
    const source = 'let total = 1;';
    assert.equal(
      caret(source, [mark(source, 'let total', 'declaration'), mark(source, 'total = 1', 'assignment')]),
      unindent`\
        > let total = 1;
        # ^^^^^^^^^ declaration
        #     ^^^^^^^^^ assignment
      `,
    );
  });

  test('an empty range where a parser inserts text', () => {
    const semicolon: Annotation = { range: [12, 12], text: ';', labels: ['semicolon.inserted'] };
    assert.equal(
      caret('return total', [semicolon]),
      unindent`\
        > return total
        #             ^ semicolon.inserted
        =             ;
      `,
    );
  });

  const say = 'Say caf&eacute;\ntwice.';

  test('an `=` row only under the line that differs', () => {
    const text = mark(say, 'caf&eacute;\ntwice.', 'text', { text: 'café\ntwice.', map: [3, 3, 8, 1, 7, 7] });
    assert.equal(
      caret(say, [text]),
      unindent`\
        > Say caf&eacute;
        #     ^^^^^^^^^^^ \\
        =     café
        > twice.
        # ^^^^^^ text
      `,
    );
  });

  test('two lines joined into one `=` row', () => {
    const text = mark(say, 'caf&eacute;\ntwice.', 'text', { text: 'cafétwice.', map: [3, 3, 8, 1, 1, 0, 6, 6] });
    assert.equal(
      caret(say, [text]),
      unindent`\
        > Say caf&eacute;
        #     ^^^^^^^^^^^ \\
        =     cafétwice.
        > twice.
        # ^^^^^^ text
      `,
    );
  });

  testFor([
    { name: 'a combining accent', text: 'cafe\u0301', shown: 'cafe\u25cc\u0301' },
    { name: 'a precomposed letter', text: 'caf\u00e9', shown: 'caf\u00e9' },
  ])('a LaTeX accent that becomes $name', ({ text, shown }) => {
    const source = "caf\\'{e}";
    assert.equal(
      caret(source, [mark(source, source, 'text', { text })]),
      unindent`\
        > caf\\'{e}
        # ^^^^^^^^ text
        = ${shown}
      `,
    );
  });
});

test('the example in README.md', () => {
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
  assert.equal(
    caret(source, annotations, { header: 'example.ts' }),
    unindent`\
      // example.ts
      > let s = 'caf&eacute;';
      # ^^^ storage.type
      #         -^^^^^^^^^^^- string
      #                       quote: single
      =          café
    `,
  );
});

describe('source lines', () => {
  testFor([
    { name: 'an empty source', source: '', expected: '' },
    { name: 'no trailing line break', source: 'a\nb', expected: '> a\n> b\n' },
    { name: 'a trailing line break', source: 'a\nb\n', expected: '> a\n> b\n' },
    { name: 'only a line break', source: '\n', expected: '>\n' },
    { name: 'CRLF', source: 'a\r\n\r\nb\r\n', expected: '> a\n>\n> b\n' },
    { name: 'a lone CR', source: 'a\rb\r', expected: '> a\u240db\u240d\n' },
    { name: 'a CR before CRLF', source: 'a\r\r\nb', expected: '> a\u240d\n> b\n' },
    { name: 'trailing whitespace', source: 'a \t\u00a0\n  \nb', expected: '> a\n>\n> b\n' },
  ])('$name', ({ source, expected }) => {
    assert.equal(caret(source, [], { collapse: false }), expected);
  });
});

describe('columns', () => {
  testFor([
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
    assert.equal(
      caret(source, [mark(source, 'x', 'label')], options),
      unindent`\
        > ${shown}x
        # ${' '.repeat([...shown].length)}^ label
      `,
    );
  });

  test('gives a combining mark one column, its placeholder included', () => {
    const source = 'e\u0301x';
    const annotations = [mark(source, '\u0301', 'accent'), mark(source, 'x', 'letter')];
    assert.equal(
      caret(source, annotations),
      unindent`\
        > e\u25cc\u0301x
        #  ^ accent
        #   ^ letter
      `,
    );
  });

  test('marks every column of an expanded tab, and one for a surrogate pair', () => {
    const source = '\t\u{1f600}';
    assert.equal(
      caret(source, [mark(source, source, 'all')]),
      unindent`\
        >     \u{1f600}
        # ^^^^^ all
      `,
    );
  });

  test('marks trailing whitespace that is trimmed from the source line', () => {
    assert.equal(
      caret('a  ', [{ range: [1, 3], labels: ['space'] }]),
      unindent`\
        > a
        #  ^^ space
      `,
    );
  });
});

describe('replacements', () => {
  test('shows what the map returns, and the standard replacement otherwise', () => {
    const replacements = new Map([
      ['\u00a0', '\u237d'],
      ['\u200b', '<0>'],
      ['\t', '\u2192'],
    ]);
    const source = '\ta\u00a0b\u200b\u200dx';
    assert.equal(
      caret(source, [mark(source, 'x', 'a\u00a0b')], { replacements }),
      unindent`\
        > \u2192a\u237db<0>\u2b1ax
        #         ^ a\u237db
      `,
    );
  });

  test('keeps the placeholder of a replaced combining mark', () => {
    const replacements = new Map([['\u0301', '\u00b4']]);
    assert.equal(caret('e\u0301', [], { replacements }), '> e\u25cc\u00b4\n');
  });
});

describe('caret rows', () => {
  const threeLines = unindent`\
    ab

    cd
  `;

  testFor([
    {
      name: 'at the start',
      source: threeLines,
      at: 0,
      expected: unindent`\
        > ab
        # ^ here
        >
        > cd
      `,
    },
    {
      name: 'inside a line',
      source: threeLines,
      at: 1,
      expected: unindent`\
        > ab
        #  ^ here
        >
        > cd
      `,
    },
    {
      name: 'at the end of a line',
      source: threeLines,
      at: 2,
      expected: unindent`\
        > ab
        #   ^ here
        >
        > cd
      `,
    },
    {
      name: 'on an empty line',
      source: threeLines,
      at: 3,
      expected: unindent`\
        > ab
        >
        # ^ here
        > cd
      `,
    },
    {
      name: 'at the end of the last line',
      source: threeLines,
      at: 6,
      expected: unindent`\
        > ab
        >
        > cd
        #   ^ here
      `,
    },
    {
      name: 'after a trailing break',
      source: threeLines,
      at: 7,
      expected: unindent`\
        > ab
        >
        > cd
        #   ^ here
      `,
    },
    {
      name: 'before a CRLF',
      source: 'ab\r\ncd',
      at: 2,
      expected: unindent`\
        > ab
        #   ^ here
        > cd
      `,
    },
    {
      name: 'after trimmed whitespace',
      source: 'ab  ',
      at: 4,
      expected: unindent`\
        > ab
        #     ^ here
      `,
    },
  ])('shows an empty range $name', ({ source, at, expected }) => {
    assert.equal(caret(source, [{ range: [at, at], labels: ['here'] }]), expected);
  });

  test('shows nothing for an annotation on an empty source', () => {
    assert.equal(caret('', [{ range: [0, 0], labels: ['here'] }]), '');
  });

  test('shows a range of only line breaks as an empty range', () => {
    assert.equal(
      caret('ab\r\n\r\ncd', [{ range: [2, 6], labels: ['newline'] }]),
      unindent`\
        > ab
        #   ^ newline
        >
        > cd
      `,
    );
  });

  testFor<{ name: string; annotation: Annotation; expected: string }>([
    {
      name: 'a range of only the CR',
      annotation: { range: [2, 3], labels: ['x'] },
      expected: unindent`\
        > ab
        #   ^ x
        >
        > cd
      `,
    },
    {
      name: 'a range that ends after the CR of an empty line',
      annotation: { range: [1, 5], labels: ['x'], attributes: { name: 'value' } },
      expected: unindent`\
        > ab
        #  ^ x
        #    name: value
        >
        > cd
      `,
    },
  ])('ends before a CRLF that the range splits: $name', ({ annotation, expected }) => {
    assert.equal(caret('ab\r\n\r\ncd', [annotation]), expected);
  });

  test('gives an empty line inside a range no row', () => {
    const source = 'ab\n\ncd\n';
    assert.equal(
      caret(source, [mark(source, 'b\n\ncd\n', 'text')]),
      unindent`\
        > ab
        #  ^ \\
        >
        > cd
        # ^^ text
      `,
    );
  });

  test('starts on the next line when the range starts with a line break', () => {
    const source = 'ab\ncd';
    assert.equal(
      caret(source, [mark(source, '\ncd', 'text')]),
      unindent`\
        > ab
        > cd
        # ^^ text
      `,
    );
  });

  test('continues overlapping ranges in the order given', () => {
    const source = 'abc\ndef\nghi';
    const annotations = [mark(source, 'bc\ndef\ng', 'outer'), mark(source, 'c\nd', 'inner'), mark(source, 'e', 'e')];
    assert.equal(
      caret(source, annotations),
      unindent`\
        > abc
        #  ^^ \\
        #   ^ \\
        > def
        # ^^^ \\
        # ^ inner
        #  ^ e
        > ghi
        # ^ outer
      `,
    );
  });

  test('keeps the given order on a line', () => {
    const annotations = [
      { range: [1, 2], labels: ['b'] },
      { range: [0, 1], labels: ['a'] },
    ] satisfies Annotation[];
    assert.equal(
      caret('ab', annotations),
      unindent`\
        > ab
        #  ^ b
        # ^ a
      `,
    );
  });

  test('marks lines of only skipped characters with dashes', () => {
    const source = '"""\nab\n"""';
    const string = mark(source, source, 'string', { text: 'ab', map: [4, 0, 2, 2, 4, 0] });
    assert.equal(
      caret(source, [string]),
      unindent`\
        > """
        # --- \\
        > ab
        # ^^ \\
        > """
        # --- string
      `,
    );
  });

  test('does not count inserted text as an emitted character', () => {
    const annotation: Annotation = { range: [0, 3], text: 'xab', map: [0, 1, 1, 0, 2, 2], labels: ['text'] };
    assert.equal(
      caret('"ab', [annotation]),
      unindent`\
        > "ab
        # -^^ text
        =  xab
      `,
    );
  });

  test('marks everything as skipped when nothing is emitted', () => {
    assert.equal(
      caret('abc', [{ range: [0, 3], text: '', labels: ['ignored'] }]),
      unindent`\
        > abc
        # --- ignored
      `,
    );
  });

  test('marks characters dropped in the middle with carets', () => {
    const annotation: Annotation = { range: [0, 3], text: 'ac', map: [1, 1, 1, 0, 1, 1], labels: ['text'] };
    assert.equal(
      caret('abc', [annotation]),
      unindent`\
        > abc
        # ^^^ text
        = ac
      `,
    );
  });
});

describe('`=` rows', () => {
  test('writes no row for text that equals its source', () => {
    const expected = unindent`\
      > ab
      # ^^ \\
      >
      > cd
      # ^^ text
    `;
    const source = 'ab\n\ncd\n';
    assert.equal(caret(source, [mark(source, source, 'text', { text: source })]), expected);
    assert.equal(caret(source, [mark(source, source, 'text')]), expected);
  });

  test('writes a row for a pair of equal lengths that changes the text', () => {
    assert.equal(
      caret('abc', [{ range: [0, 3], text: 'ABC', labels: ['text'] }]),
      unindent`\
        > abc
        # ^^^ text
        = ABC
      `,
    );
  });

  test('copies the rest of the range when the map leaves out its last pair', () => {
    const source = '&amp;\nb&';
    const annotation = mark(source, source, 'text', { text: '&\nb&', map: [5, 1] });
    assert.equal(
      caret(source, [annotation]),
      unindent`\
        > &amp;
        # ^^^^^ \\
        = &
        > b&
        # ^^ text
      `,
    );
  });

  test('does not split a pair marked as transformed', () => {
    const source = 'ab\ncd';
    const details = { text: 'AB\nCD', map: [5, 5] };
    const split = mark(source, source, 'text', details);
    const whole = mark(source, source, 'text', { ...details, map: [0, 0, 5, 5] });
    assert.equal(
      caret(source, [split]),
      unindent`\
        > ab
        # ^^ \\
        = AB
        > cd
        # ^^ text
        = CD
      `,
    );
    assert.equal(
      caret(source, [whole]),
      unindent`\
        > ab
        # ^^ \\
        = AB\u240aCD
        > cd
        # ^^ text
      `,
    );
  });

  test('shows every line break of text from one source line', () => {
    const source = 'x = "a\\nb"';
    const string = mark(source, '"a\\nb"', 'string', { text: 'a\nB\n', map: [1, 0, 1, 1, 2, 1, 1, 2, 1, 0] });
    assert.equal(
      caret(source, [string]),
      unindent`\
        > x = "a\\nb"
        #     -^^^^- string
        =      a\u240aB\u240a
      `,
    );
  });

  test('follows the attribute rows', () => {
    const annotation: Annotation = { range: [0, 1], text: 'A', labels: ['x'], attributes: { name: 'value' } };
    assert.equal(
      caret('a', [annotation]),
      unindent`\
        > a
        # ^ x
        #   name: value
        = A
      `,
    );
  });

  test('renders its text like a source line', () => {
    const annotation: Annotation = { range: [1, 2], text: 'a\tb\u200b ', labels: ['text'] };
    assert.equal(
      caret('xy', [annotation]),
      unindent`\
        > xy
        #  ^ text
        =  a  b\u2b1a
      `,
    );
  });

  test('waits for a line with a caret when the text starts on skipped characters', () => {
    const source = 'x = "\nfoo"';
    const string = mark(source, '"\nfoo"', 'string', { text: ' foo', map: [1, 0, 1, 1, 3, 3, 1, 0] });
    assert.equal(
      caret(source, [string]),
      unindent`\
        > x = "
        #     - \\
        > foo"
        # ^^^- string
        =  foo
      `,
    );
  });

  test('waits for a line with a caret when the range starts with a line break', () => {
    const source = 'ab\ncd';
    const text = mark(source, '\ncd', 'text', { text: ' cd', map: [1, 1, 2, 2] });
    assert.equal(
      caret(source, [text]),
      unindent`\
        > ab
        > cd
        # ^^ text
        =  cd
      `,
    );
  });

  testFor<{ name: string; source: string; text: string; map?: number[]; expected: string }>([
    {
      name: 'shows a decoded CRLF as two symbols',
      source: 'a\\r\\nb',
      text: 'a\r\nb',
      map: [1, 1, 4, 2, 1, 1],
      expected: unindent`\
        > a\\r\\nb
        # ^^^^^^ x
        = a\u240d\u240ab
      `,
    },
    {
      name: 'does not split at a break that the source has no break for, before a continued line',
      source: unindent`\
        one\\n\\
        two`,
      text: 'one\ntwo',
      map: [3, 3, 2, 1, 2, 0, 3, 3],
      expected: unindent`\
        > one\\n\\
        # ^^^^^- \\
        = one\u240atwo
        > two
        # ^^^ x
      `,
    },
    {
      name: 'does not split at a break that comes from the middle of a later line',
      source: unindent`\
        a
        b<br>c`,
      text: 'a b\nc',
      map: [1, 1, 1, 1, 1, 1, 4, 1, 1, 1],
      expected: unindent`\
        > a
        # ^ \\
        = a b\u240ac
        > b<br>c
        # ^^^^^^ x
      `,
    },
    {
      name: 'does not split at a break whose pair adds text after it',
      source: unindent`\
        ab
        cd`,
      text: 'ab\n  cd',
      map: [2, 2, 1, 3, 2, 2],
      expected: unindent`\
        > ab
        # ^^ \\
        = ab\u240a  cd
        > cd
        # ^^ x
      `,
    },
    {
      name: 'does not show CRLF that becomes LF',
      source: 'a\r\nb\r\n',
      text: 'a\nb\n',
      map: [1, 1, 2, 1, 1, 1, 2, 1],
      expected: unindent`\
        > a
        # ^ \\
        > b
        # ^ x
      `,
    },
    {
      name: 'does not show the final line break of text without a map',
      source: unindent`\
        a&amp;b
      `,
      text: 'a&b\n',
      expected: unindent`\
        > a&amp;b
        # ^^^^^^^ x
        = a&b
      `,
    },
    {
      name: 'shows a final line break that the source does not have',
      source: 'one',
      text: 'one\n',
      map: [3, 3, 0, 1],
      expected: unindent`\
        > one
        # ^^^ x
        = one\u240a
      `,
    },
    {
      name: 'does not show a backslash dropped together with the line break',
      source: unindent`\
        one\\
        two`,
      text: 'one\ntwo',
      map: [3, 3, 2, 1, 3, 3],
      expected: unindent`\
        > one\\
        # ^^^^ \\
        > two
        # ^^^ x
      `,
    },
    {
      name: 'does not show a hard break without its trailing spaces',
      source: 'one  \ntwo',
      text: 'one\ntwo',
      map: [3, 3, 3, 1, 3, 3],
      expected: unindent`\
        > one
        # ^^^^^ \\
        > two
        # ^^^ x
      `,
    },
    {
      name: 'does not show indentation dropped together with the line break',
      source: unindent`\
        a
          b`,
      text: 'a\nb',
      map: [1, 1, 3, 1, 1, 1],
      expected: unindent`\
        > a
        # ^ \\
        >   b
        # ^^^ x
      `,
    },
    {
      name: 'shows a trailing space added without a map',
      source: unindent`\
        a
      `,
      text: 'a \n',
      expected: unindent`\
        > a
        # ^ x
        = a
      `,
    },
    {
      name: 'marks text dropped before a CRLF that becomes LF as skipped',
      source: 'foo<!--c-->\r\n> bar',
      text: 'foo\nbar',
      map: [3, 3, 8, 0, 2, 1, 2, 0, 3, 3],
      expected: unindent`\
        > foo<!--c-->
        # ^^^-------- \\
        > > bar
        # --^^^ x
      `,
    },
    {
      name: 'shows a final line break when the source has one only in the middle',
      source: unindent`\
        a
        b`,
      text: 'a\n',
      expected: unindent`\
        > a
        # ^ \\
        = a\u240a
        > b
        # ^ x
      `,
    },
    {
      name: 'shows trailing spaces dropped without a map',
      source: 'one  \n',
      text: 'one\n',
      expected: unindent`\
        > one
        # ^^^^^ x
        = one
      `,
    },
    {
      name: 'shows spaces dropped between words without a map',
      source: unindent`\
        a  b
      `,
      text: 'a b\n',
      expected: unindent`\
        > a  b
        # ^^^^ x
        = a b
      `,
    },
    {
      name: 'shows a line in a pair marked as transformed, together with its line break',
      source: 'one  \n',
      text: 'one  \n',
      map: [0, 0, 6, 6],
      expected: unindent`\
        > one
        # ^^^^^ x
        = one
      `,
    },
    {
      name: 'shows text dropped before a pair that holds the end of the line',
      source: unindent`\
        a-b&
        c`,
      text: 'ab+\nc',
      map: [1, 1, 1, 0, 3, 3, 1, 1],
      expected: unindent`\
        > a-b&
        # ^^^^ \\
        = ab+
        > c
        # ^ x
      `,
    },
    {
      name: 'shows a dropped character before an equal pair marked as transformed',
      source: unindent`\
        a-b
        c`,
      text: 'ab\nc',
      map: [1, 1, 1, 0, 0, 0, 2, 2, 1, 1],
      expected: unindent`\
        > a-b
        # ^^^ \\
        = ab
        > c
        # ^ x
      `,
    },
    {
      name: 'marks text dropped next to a line break as skipped',
      source: unindent`\
        foo<!--c-->
        > bar`,
      text: 'foo\nbar',
      map: [3, 3, 8, 0, 1, 1, 2, 0, 3, 3],
      expected: unindent`\
        > foo<!--c-->
        # ^^^-------- \\
        > > bar
        # --^^^ x
      `,
    },
  ])('$name', ({ source, text, map, expected }) => {
    assert.equal(caret(source, [mark(source, source, 'x', { text, map })]), expected);
  });

  test('gives a line break that becomes a space a bare row', () => {
    assert.equal(
      caret('ab\ncd', [mark('ab\ncd', '\n', 'x', { text: ' ' })]),
      unindent`\
        > ab
        #   ^ x
        =
        > cd
      `,
    );
  });

  test('stands under the first mark when nothing in the range is emitted', () => {
    const annotation: Annotation = { range: [1, 3], text: ';', map: [0, 1, 2, 0], labels: ['text'] };
    assert.equal(
      caret('abc', [annotation]),
      unindent`\
        > abc
        #  -- text
        =  ;
      `,
    );
  });
});

describe('labels and attributes', () => {
  test('writes more annotations on a line than a call can have arguments', () => {
    const annotations = Array.from({ length: 200_000 }, () => ({ range: [0, 1], labels: ['x'] }) satisfies Annotation);
    assert.equal(caret('a', annotations), '> a\n' + '# ^ x\n'.repeat(annotations.length));
  });

  test('writes more attributes than a call can have arguments', () => {
    const attributes = Object.fromEntries(Array.from({ length: 200_000 }, (_, index) => [`a${index}`, 'x']));
    const rows = Object.keys(attributes).map((name) => `#   ${name}: x\n`);
    assert.equal(caret('a', [{ range: [0, 1], labels: ['x'], attributes }]), '> a\n# ^ x\n' + rows.join(''));
  });

  test('writes labels and attributes in the order given', () => {
    const annotation: Annotation = { range: [1, 2], labels: ['b', 'a'], attributes: { z: '1', a: '2' } };
    assert.equal(
      caret('xy', [annotation]),
      unindent`\
        > xy
        #  ^ b a
        #    z: 1
        #    a: 2
      `,
    );
  });

  test('ends the row after the marks without labels', () => {
    const annotation: Annotation = { range: [0, 2], labels: [], attributes: { name: 'value' } };
    assert.equal(
      caret('ab', [annotation]),
      unindent`\
        > ab
        # ^^
        #    name: value
      `,
    );
  });

  test('writes labels and attributes only on the last line of a range', () => {
    const annotation: Annotation = { range: [0, 3], labels: ['x'], attributes: { name: 'value' } };
    assert.equal(
      caret('a\nb', [annotation]),
      unindent`\
        > a
        # ^ \\
        > b
        # ^ x
        #   name: value
      `,
    );
  });

  test('renders them like a source line, with line breaks replaced too', () => {
    const annotation: Annotation = {
      range: [0, 1],
      labels: ['a\tb', 'e\u0301'],
      attributes: { text: 'a\r\n\tb\u200b ', empty: '' },
    };
    assert.equal(
      caret('x', [annotation]),
      unindent`\
        > x
        # ^ a   b e\u25cc\u0301
        #   text: a\u240d\u240a b\u2b1a
        #   empty:
      `,
    );
  });
});

describe('collapsing', () => {
  const source = unindent`\
    1
    2
    3
    4
    5
    6
    7
    8
    9
  `;

  testFor<{ name: string; at: string[]; options?: CaretOptions; expected: string }>([
    {
      name: 'a source without annotations',
      at: [],
      expected: unindent`\
        @@ 9 lines @@
      `,
    },
    {
      name: 'the start and the end',
      at: ['5'],
      expected: unindent`\
        @@ 3 lines @@
        > 4
        > 5
        # ^ x
        > 6
        @@ 3 lines @@
      `,
    },
    {
      name: 'nothing for runs of one line',
      at: ['3', '7'],
      expected: unindent`\
        > 1
        > 2
        > 3
        # ^ x
        > 4
        > 5
        > 6
        > 7
        # ^ x
        > 8
        > 9
      `,
    },
    {
      name: 'a run of two lines between annotations',
      at: ['2', '7'],
      expected: unindent`\
        > 1
        > 2
        # ^ x
        > 3
        @@ 2 lines @@
        > 6
        > 7
        # ^ x
        > 8
        > 9
      `,
    },
    {
      name: 'without context',
      at: ['3', '5'],
      options: { contextLines: 0 },
      expected: unindent`\
        @@ 2 lines @@
        > 3
        # ^ x
        > 4
        > 5
        # ^ x
        @@ 4 lines @@
      `,
    },
    {
      name: 'with more context',
      at: ['5'],
      options: { contextLines: 2 },
      expected: unindent`\
        @@ 2 lines @@
        > 3
        > 4
        > 5
        # ^ x
        > 6
        > 7
        @@ 2 lines @@
      `,
    },
    {
      name: 'nothing when disabled',
      at: ['5'],
      options: { collapse: false },
      expected: unindent`\
        > 1
        > 2
        > 3
        > 4
        > 5
        # ^ x
        > 6
        > 7
        > 8
        > 9
      `,
    },
  ])('omits $name', ({ at, options, expected }) => {
    const annotations = at.map((text) => mark(source, text, 'x'));
    assert.equal(caret(source, annotations, options), expected);
  });
});

describe('omitted lines before', () => {
  testFor<{ name: string; options: CaretOptions; expected: string }>([
    {
      name: 'nothing by default',
      options: {},
      expected: unindent`\
        > a
        > b
        # ^ x
      `,
    },
    {
      name: 'a marker',
      options: { omittedLinesBefore: 19 },
      expected: unindent`\
        @@ 19 lines @@
        > a
        > b
        # ^ x
      `,
    },
    {
      name: 'a marker for a single line',
      options: { omittedLinesBefore: 1 },
      expected: unindent`\
        @@ 1 line @@
        > a
        > b
        # ^ x
      `,
    },
    {
      name: 'a marker when collapsing is disabled',
      options: { omittedLinesBefore: 3, collapse: false },
      expected: unindent`\
        @@ 3 lines @@
        > a
        > b
        # ^ x
      `,
    },
    {
      name: 'one marker with a collapsed line',
      options: { omittedLinesBefore: 3, contextLines: 0 },
      expected: unindent`\
        @@ 4 lines @@
        > b
        # ^ x
      `,
    },
  ])('writes $name', ({ options, expected }) => {
    assert.equal(caret('a\nb', [mark('a\nb', 'b', 'x')], options), expected);
  });

  test('writes a marker before an empty source', () => {
    assert.equal(caret('', [], { omittedLinesBefore: 4 }), '@@ 4 lines @@\n');
  });
});

// Each example has a header, which has no margin. So `unindent` keeps the margin of the other rows.
describe('line numbers', () => {
  test('the example in format.md', () => {
    const code = unindent`\
      function total(values) {
        // running total
        let sum = 0;
    `;
    const source = code + '\n'.repeat(12);
    const annotations = [mark(source, '// running total', 'comment.line.double-slash.ts')];
    assert.equal(
      caret(source, annotations, { header: 'total.ts', showLineNumbers: true, omittedLinesBefore: 4 }),
      unindent`\
        // total.ts
            @@ 4 lines @@
          5 > function total(values) {
          6 >   // running total
            #   ^^^^^^^^^^^^^^^^ comment.line.double-slash.ts
          7 >   let sum = 0;
            @@ 12 lines @@
      `,
    );
  });

  testFor<{ name: string; options: CaretOptions; expected: string }>([
    {
      name: 'from 1',
      options: {},
      expected: unindent`\
        // a.md
          1 > a
          2 > b
            # ^ x
      `,
    },
    {
      name: 'from a given number',
      options: { startLineNumberingAt: 40 },
      expected: unindent`\
        // a.md
         40 > a
         41 > b
            # ^ x
      `,
    },
    {
      name: 'after the lines left out',
      options: { omittedLinesBefore: 19 },
      expected: unindent`\
        // a.md
            @@ 19 lines @@
         20 > a
         21 > b
            # ^ x
      `,
    },
    {
      name: 'from a given number, whatever was left out',
      options: { omittedLinesBefore: 19, startLineNumberingAt: 40 },
      expected: unindent`\
        // a.md
            @@ 19 lines @@
         40 > a
         41 > b
            # ^ x
      `,
    },
    {
      name: 'in a margin that widens for the first number that needs it',
      options: { startLineNumberingAt: 999 },
      expected: unindent`\
        // a.md
        999 > a
        1000 > b
             # ^ x
      `,
    },
    {
      name: 'in a margin of a given width',
      options: { lineNumberMarginWidth: 5 },
      expected: unindent`\
        // a.md
            1 > a
            2 > b
              # ^ x
      `,
    },
    {
      name: 'in a narrow margin that widens',
      options: { lineNumberMarginWidth: 1, startLineNumberingAt: 9 },
      expected: unindent`\
        // a.md
        9 > a
        10 > b
           # ^ x
      `,
    },
    {
      name: 'with the margin of the lines left out on their marker',
      options: { omittedLinesBefore: 1233 },
      expected: unindent`\
        // a.md
             @@ 1233 lines @@
        1234 > a
        1235 > b
             # ^ x
      `,
    },
    {
      name: 'in a margin that widens right after a marker',
      options: { omittedLinesBefore: 999 },
      expected: unindent`\
        // a.md
            @@ 999 lines @@
        1000 > a
        1001 > b
             # ^ x
      `,
    },
    {
      name: 'below front matter without a margin',
      options: { frontMatter: 'a: 1' },
      expected: unindent`\
        ---
        a: 1
        ---
        // a.md
          1 > a
          2 > b
            # ^ x
      `,
    },
  ])('counts $name', ({ options, expected }) => {
    const annotations = [mark('a\nb', 'b', 'x')];
    assert.equal(caret('a\nb', annotations, { header: 'a.md', showLineNumbers: true, ...options }), expected);
  });

  test('shows none when only the first number is given', () => {
    assert.equal(caret('a', [], { startLineNumberingAt: 40, collapse: false }), '> a\n');
  });
});

describe('repeated source lines', () => {
  const source = 'abcd';
  const annotations = ['a', 'b', 'c', 'd'].map((text) => mark(source, text, text));

  test('the example in format.md', () => {
    const code = 'export const total = price * count;';
    const tokens = [
      mark(code, 'export', 'keyword.export'),
      mark(code, 'const', 'storage.type'),
      mark(code, 'total', 'variable.constant'),
      mark(code, '=', 'operator.assignment'),
      mark(code, 'price', 'variable.read'),
      mark(code, '*', 'operator.arithmetic'),
      mark(code, 'count', 'variable.read'),
    ];
    assert.equal(
      caret(code, tokens, { annotationsPerSourceLine: 3 }),
      unindent`\
        > export const total = price * count;
        # ^^^^^^ keyword.export
        #        ^^^^^ storage.type
        #              ^^^^^ variable.constant
        ^ export const total = price * count;
        #                    ^ operator.assignment
        #                      ^^^^^ variable.read
        #                            ^ operator.arithmetic
        ^ export const total = price * count;
        #                              ^^^^^ variable.read
      `,
    );
  });

  test('writes no repeat after the last annotation', () => {
    assert.equal(
      caret(source, annotations, { annotationsPerSourceLine: 2 }),
      unindent`\
        > abcd
        # ^ a
        #  ^ b
        ^ abcd
        #   ^ c
        #    ^ d
      `,
    );
  });

  test('keeps the rows of an annotation together', () => {
    const transformed = { ...annotations[0], text: 'A', attributes: { name: 'value' } };
    assert.equal(
      caret(source, [transformed, annotations[1]], { annotationsPerSourceLine: 1 }),
      unindent`\
        > abcd
        # ^ a
        #   name: value
        = A
        ^ abcd
        #  ^ b
      `,
    );
  });

  test('gives a repeat no line number', () => {
    const options = { header: 'a.md', showLineNumbers: true, annotationsPerSourceLine: 1 };
    assert.equal(
      caret(source, annotations.slice(0, 2), options),
      unindent`\
        // a.md
          1 > abcd
            # ^ a
            ^ abcd
            #  ^ b
      `,
    );
  });
});

describe('mask', () => {
  test('the example in format.md', () => {
    const source = 'Two [guide](install.md)s say café.';
    const annotations = [
      mark(source, 'Two ', 'text'),
      mark(source, 'guide', 'text.link.text'),
      mark(source, 'install.md', 'url'),
      mark(source, 's', 'text', {}, source.indexOf(')')),
    ];
    assert.equal(
      caret(source, annotations, { showMask: true }),
      unindent`\
        > Two [guide](install.md)s say café.
        #     -     --          -  ---------
        # ^^^^ text
        #      ^^^^^ text.link.text
        #             ^^^^^^^^^^ url
        #                        ^ text
      `,
    );
  });

  test('shows the characters that an annotation skips', () => {
    const string = mark("'a-b'", "'a-b'", 'string', { text: 'ab', map: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0] });
    assert.equal(
      caret("'a-b'", [string], { showMask: true }),
      unindent`\
        > 'a-b'
        # - - -
        # -^^^- string
        =  ab
      `,
    );
  });

  test('is as wide as the characters it stands under', () => {
    assert.equal(
      caret('a\tb', [], { showMask: true }),
      unindent`\
        > a   b
        # -----
      `,
    );
  });

  test('keeps a line from being omitted', () => {
    const source = unindent`\
      a
      b
      c
      d
    `;
    const annotations = [mark(source, 'a\n', 'x'), mark(source, 'b\n', 'x'), mark(source, 'c\n', 'x')];
    assert.equal(
      caret(source, annotations, { showMask: true, contextLines: 0 }),
      unindent`\
        > a
        # ^ x
        > b
        # ^ x
        > c
        # ^ x
        > d
        # -
      `,
    );
  });

  test('covers an annotation that started on an earlier line', () => {
    const source = 'ab\ncd ef';
    assert.equal(
      caret(source, [mark(source, 'b\ncd', 'x')], { showMask: true }),
      unindent`\
        > ab
        # -
        #  ^ \\
        > cd ef
        #    --
        # ^^ x
      `,
    );
  });
});

describe('wrapping', () => {
  const options = { useLineWrapping: true, lineWrappingWidth: 30, labelMarginWidth: 10 };
  const source = 'Read every comment and string in it.';

  test('a long line, with labels below the marks', () => {
    const annotations = [mark(source, 'comment', 'text.paragraph.list.item.strong')];
    assert.equal(
      caret(source, annotations, options),
      unindent`\
        > Read every comment
        #            ^^^^^^^
        #            text.paragraph.\\
        #              list.item.\\
        #              strong
        |  and string in it.
      `,
    );
  });

  test('an annotation over two line segments', () => {
    assert.equal(
      caret(source, [mark(source, 'comment and', 'text')], options),
      unindent`\
        > Read every comment
        #            ^^^^^^^ \\
        |  and string in it.
        # ^^^^ text
      `,
    );
  });

  test('annotations that meet where a line wraps', () => {
    const annotations = [
      mark(source, 'comment', 'before'),
      { range: [18, 18], labels: ['at'] },
      mark(source, ' and', 'after'),
    ] satisfies Annotation[];
    assert.equal(
      caret(source, annotations, options),
      unindent`\
        > Read every comment
        #            ^^^^^^^ before
        |  and string in it.
        # ^ at
        # ^^^^ after
      `,
    );
  });

  test('every label below the marks when one does not fit', () => {
    const annotation: Annotation = {
      range: [11, 18],
      labels: ['one', 'two'],
      attributes: { key: 'a longer value' },
    };
    assert.equal(
      caret('Read every comment', [annotation], options),
      unindent`\
        > Read every comment
        #            ^^^^^^^
        #            one
        #            two
        #            key: a longer va\\
        #              lue
      `,
    );
  });

  test('an attribute below the marks, shown as it is next to them', () => {
    const annotation: Annotation = { range: [0, 3], labels: ['x'], attributes: { key: 'some\tvalue here' } };
    const replacements = new Map([[' ', '\u00b7']]);
    assert.equal(
      caret('abc', [annotation], { ...options, lineWrappingWidth: 60, replacements }),
      unindent`\
        > abc
        # ^^^ x
        #     key: some    value·here
      `,
    );
    assert.equal(
      caret('abc', [annotation], { ...options, lineWrappingWidth: 26, replacements }),
      unindent`\
        > abc
        # ^^^
        # x
        # key: some    value·here
      `,
    );
    assert.equal(
      caret('abc', [annotation], { ...options, lineWrappingWidth: 18, replacements }),
      unindent`\
        > abc
        # ^^^
        # x
        # key: some    va\\
        #   lue·here
      `,
    );
  });

  test('transformed text, which can use the label margin', () => {
    const transformed = { text: 'comment, which is now a longer text' };
    assert.equal(
      caret(source, [mark(source, 'comment', 'text', transformed)], options),
      unindent`\
        > Read every comment
        #            ^^^^^^^ text
        =            comment, which is
        =             now a longer
        =             text
        |  and string in it.
      `,
    );
  });

  test('the line number margin as part of the width', () => {
    assert.equal(
      caret(source, [mark(source, 'every', 'x')], { ...options, header: 'a.md', showLineNumbers: true }),
      unindent`\
        // a.md
          1 > Read every
            #      ^^^^^ x
            |  comment and
            |  string in it.
      `,
    );
  });

  test('a mask and a repeat for each line segment', () => {
    const annotations = [mark(source, 'Read', 'a'), mark(source, 'every', 'b'), mark(source, 'string', 'c')];
    assert.equal(
      caret(source, annotations, { ...options, showMask: true, annotationsPerSourceLine: 1 }),
      unindent`\
        > Read every comment
        #            -------
        # ^^^^ a
        ^ Read every comment
        #      ^^^^^ b
        |  and string in it.
        # ----        ------
        #      ^^^^^^ c
      `,
    );
  });

  test('whitespace at the end that a replacement makes visible', () => {
    const replacements = new Map([[' ', '\u00b7']]);
    assert.equal(
      caret('abc' + ' '.repeat(30), [], { ...options, collapse: false, replacements }),
      unindent`\
        > abc
        | ··················
        | ············
      `,
    );
  });

  test('room for the continuation of an annotation without room for labels', () => {
    const text = 'abcdefghij abcdefgh abcdefghij';
    assert.equal(
      caret(text, [{ range: [0, text.length], labels: ['x'] }], {
        useLineWrapping: true,
        lineWrappingWidth: 23,
        labelMarginWidth: 0,
      }),
      unindent`\
        > abcdefghij abcdefgh
        # ^^^^^^^^^^^^^^^^^^^ \\
        |  abcdefghij
        # ^^^^^^^^^^^ x
      `,
    );
  });

  test('a line without annotations as one line of context', () => {
    const text = `${source}\n${source}\nx`;
    assert.equal(
      caret(text, [{ range: [text.length - 1, text.length], labels: ['x'] }], options),
      unindent`\
        > Read every comment
        |  and string in it.
        > Read every comment
        |  and string in it.
        > x
        # ^ x
      `,
    );
  });
});

describe('front matter', () => {
  testFor([
    { name: 'a trailing line break', frontMatter: 'a: 1\n', expected: '---\na: 1\n---\n> x\n' },
    { name: 'a trailing `\\r\\n`', frontMatter: 'a: 1\r\n', expected: '---\na: 1\r\n---\n> x\n' },
    { name: 'text as it is', frontMatter: '\n\ta:  1 \n\n', expected: '---\n\n\ta:  1 \n\n---\n> x\n' },
    { name: 'nothing for an empty text', frontMatter: '', expected: '> x\n' },
  ])('writes $name', ({ frontMatter, expected }) => {
    assert.equal(caret('x', [], { frontMatter }), expected);
  });

  test('goes before the header and the marker for omitted lines', () => {
    assert.equal(
      caret('x', [], { frontMatter: 'a: 1', header: 'a.md', omittedLinesBefore: 4, collapse: false }),
      unindent`\
        ---
        a: 1
        ---
        // a.md
        @@ 4 lines @@
        > x
      `,
    );
  });
});

describe('header', () => {
  testFor([
    { name: 'several lines', header: 'a.md\n\n  indented ', expected: '// a.md\n//\n//   indented\n> x\n' },
    { name: 'a trailing line break', header: 'a.md\n', expected: '// a.md\n> x\n' },
    { name: 'nothing for an empty header', header: '', expected: '> x\n' },
  ])('writes $name', ({ header, expected }) => {
    assert.equal(caret('x', [], { header }), expected);
  });
});

/** An annotation on the first place `text` occurs in the source, from `after`. */
function mark(source: string, text: string, label: string, details: Details = {}, after = 0): Annotation {
  const start = source.indexOf(text, after);
  return { range: [start, start + text.length], labels: [label], ...details };
}

// cspell:ignore cafétwice nghi precomposed
