import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import type { RenderedText, RenderSettings } from './render.ts';
import { formatRow, renderJoined, renderText } from './render.ts';

const defaults: RenderSettings = { tabWidth: 4, replacements: undefined };

describe('renderText', () => {
  testFor([
    { name: 'an empty text', text: '', shown: '', columns: [0] },
    { name: 'plain text', text: 'a b', shown: 'a b', columns: [0, 1, 2, 3] },
    { name: 'trailing spaces', text: 'a ', shown: 'a ', columns: [0, 1, 2] },
    { name: 'a wide character', text: '\u6f22x', shown: '\u6f22x', columns: [0, 1, 2] },
    { name: 'a surrogate pair', text: '\u{1f600}x', shown: '\u{1f600}x', columns: [0, 0, 1, 2] },
    { name: 'a tab at the start', text: '\tx', shown: '    x', columns: [0, 4, 5] },
    { name: 'a tab before a tab stop', text: 'abc\tx', shown: 'abc x', columns: [0, 1, 2, 3, 4, 5] },
    { name: 'a tab on a tab stop', text: 'abcd\tx', shown: 'abcd    x', columns: [0, 1, 2, 3, 4, 8, 9] },
    { name: 'the first and last C0 control', text: '\0\u001f', shown: '\u2400\u241f', columns: [0, 1, 2] },
    { name: 'line breaks', text: '\r\n', shown: '\u240d\u240a', columns: [0, 1, 2] },
    { name: 'DEL', text: '\u007f', shown: '\u2421', columns: [0, 1] },
    { name: 'NEL and line separators', text: '\u0085\u2028\u2029', shown: '\u2424\u2424\u2424', columns: [0, 1, 2, 3] },
    { name: 'the first and last C1 control', text: '\u0080\u009f', shown: '\ufffd\ufffd', columns: [0, 1, 2] },
    { name: 'a no-break space', text: '\u00a0', shown: '\u00a0', columns: [0, 1] },
    { name: 'a soft hyphen', text: '\u00ad', shown: '\u2027', columns: [0, 1] },
    { name: 'zero-width characters', text: '\u200b\ufeff', shown: '\u2b1a\u2b1a', columns: [0, 1, 2] },
    { name: 'a zero-width mark', text: '\ufe0f', shown: '\u2b1a', columns: [0, 1] },
    { name: 'a zero-width character outside the BMP', text: '\u{e0001}', shown: '\u2b1a', columns: [0, 0, 1] },
    { name: 'a combining mark', text: 'e\u0301x', shown: 'e\u25cc\u0301x', columns: [0, 1, 2, 3] },
    { name: 'a spacing mark', text: '\u0903', shown: '\u25cc\u0903', columns: [0, 1] },
    { name: 'an enclosing mark', text: '\u20dd', shown: '\u25cc\u20dd', columns: [0, 1] },
  ])('renders $name', ({ text, shown, columns }) => {
    const rendered = renderText(text, 0, defaults);
    assert.equal(rendered.text, shown);
    assert.deepEqual(rendered.columns, columns);
  });

  test('counts columns and tab stops from the start column', () => {
    const rendered = renderText('a\tb', 5, defaults);
    assert.equal(rendered.text, 'a  b');
    assert.deepEqual(rendered.columns, [5, 6, 8, 9]);
  });

  test('expands tabs to the tab width', () => {
    const rendered = renderText('a\tb', 0, { ...defaults, tabWidth: 2 });
    assert.equal(rendered.text, 'a b');
    assert.deepEqual(rendered.columns, [0, 1, 2, 3]);
  });

  testFor([
    { name: 'a replaced character', text: 'ab', char: 'a', replacement: 'x', shown: 'xb', columns: [0, 1, 2] },
    { name: 'a longer replacement', text: 'ab', char: 'a', replacement: '<a>', shown: '<a>b', columns: [0, 3, 4] },
    {
      name: 'a replacement outside the BMP',
      text: 'ab',
      char: 'a',
      replacement: '\u{1f600}',
      shown: '\u{1f600}b',
      columns: [0, 1, 2],
    },
    { name: 'an empty replacement', text: 'ab', char: 'a', replacement: '', shown: 'b', columns: [0, 0, 1] },
    { name: 'a replaced tab', text: '\tb', char: '\t', replacement: '>', shown: '>b', columns: [0, 1, 2] },
    {
      name: 'a replaced mark after its placeholder',
      text: '\u0301',
      char: '\u0301',
      replacement: '\u00b4',
      shown: '\u25cc\u00b4',
      columns: [0, 1],
    },
    {
      name: 'the standard replacement of other characters',
      text: '\u200b',
      char: 'a',
      replacement: 'x',
      shown: '\u2b1a',
      columns: [0, 1],
    },
  ])('uses the replacement map for $name', ({ text, char, replacement, shown, columns }) => {
    const replacements = new Map([[char, replacement]]);
    const rendered = renderText(text, 0, { ...defaults, replacements });
    assert.equal(rendered.text, shown);
    assert.deepEqual(rendered.columns, columns);
  });
});

describe('rendered offsets', () => {
  testFor([
    { name: 'a tab', text: 'a\tb', expected: ['a', '   ', 'b'] },
    { name: 'a surrogate pair', text: '\u{1f600}b', expected: ['', '\u{1f600}', 'b'] },
    { name: 'a mark with its placeholder', text: 'e\u0301b', expected: ['e', '\u25cc\u0301', 'b'] },
  ])('give what is shown for each code unit of $name', ({ text, expected }) => {
    const rendered = renderText(text, 0, defaults);
    assert.deepEqual(shownCodeUnits(rendered), expected);
  });

  function shownCodeUnits(rendered: RenderedText): string[] {
    const { text, offsets } = rendered;
    return offsets.slice(1).map((end, index) => text.slice(offsets[index], end));
  }
});

describe('renderJoined', () => {
  test('starts the tab stops again in each text, and shows the separator as it is', () => {
    const replacements = new Map([[' ', '\u00b7']]);
    assert.deepEqual(renderJoined(['a b', '\tc'], ': ', { ...defaults, replacements }), {
      text: 'a\u00b7b:     c',
      columns: [0, 1, 2, 3, 4, 5, 9, 10],
      offsets: [0, 1, 2, 3, 4, 5, 9, 10],
    });
  });

  test('has no width without texts', () => {
    assert.deepEqual(renderJoined([], ' ', defaults), { text: '', columns: [0], offsets: [0] });
  });
});

describe('formatRow', () => {
  testFor([
    { name: 'text at the first column', prefix: '>', column: 0, text: 'ab', expected: '> ab' },
    { name: 'text at a later column', prefix: '#', column: 3, text: '^^', expected: '#    ^^' },
    { name: 'text without its trailing whitespace', prefix: '=', column: 1, text: 'a \u00a0\u3000', expected: '=  a' },
    { name: 'only the prefix for an empty text', prefix: '>', column: 0, text: '', expected: '>' },
    { name: 'only the prefix for whitespace', prefix: '=', column: 4, text: '  ', expected: '=' },
  ])('writes $name', ({ prefix, column, text, expected }) => {
    assert.equal(formatRow(prefix, column, text), expected);
  });
});
