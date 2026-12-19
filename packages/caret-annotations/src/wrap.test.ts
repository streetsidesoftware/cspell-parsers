import assert from 'node:assert/strict';
import { describe } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import { renderText } from './render.ts';
import { wrapLabel, wrapText } from './wrap.ts';

const settings = { tabWidth: 4, replacements: undefined };

describe('wrapText', () => {
  testFor([
    { name: 'nothing that fits', text: 'one two', width: 7, expected: ['one two'] },
    { name: 'an empty line', text: '', width: 5, expected: [''] },
    { name: 'before the last space that fits', text: 'one two three', width: 8, expected: ['one two', ' three'] },
    { name: 'before a space right at the limit', text: 'one to', width: 3, expected: ['one', ' to'] },
    { name: 'before the first of several spaces', text: 'one   to', width: 5, expected: ['one', '   to'] },
    {
      name: 'before a space rather than after punctuation',
      text: 'a b,code',
      width: 5,
      expected: ['a', ' b,', 'code'],
    },
    { name: 'after punctuation', text: 'one,two.three', width: 9, expected: ['one,two.', 'three'] },
    { name: 'after a symbol', text: 'one+two', width: 6, expected: ['one+', 'two'] },
    { name: 'after a symbol outside the BMP', text: 'a\u{1f600}bcd', width: 4, expected: ['a\u{1f600}', 'bcd'] },
    { name: 'after punctuation at the start', text: '-12345678', width: 4, expected: ['-', '1234', '5678'] },
    { name: 'zero-width characters at the end', text: 'ab\ufeff\ufeff', width: 3, expected: ['ab\ufeff', '\ufeff'] },
    { name: 'inside a word', text: 'abcdefgh', width: 3, expected: ['abc', 'def', 'gh'] },
    {
      name: 'without splitting a surrogate pair',
      text: 'ab\u{20000}\u{20000}',
      width: 3,
      expected: ['ab\u{20000}', '\u{20000}'],
    },
    {
      name: 'without splitting a letter from its accent',
      text: 'abe\u0301cd',
      width: 3,
      expected: ['ab', 'e\u0301c', 'd'],
    },
    { name: 'away from a no-break space', text: 'abcd\u00a0ef', width: 5, expected: ['abc', 'd\u00a0ef'] },
    { name: 'next to a no-break space when nothing else fits', text: 'a\u00a0b', width: 2, expected: ['a\u00a0', 'b'] },
    { name: 'no line segment of only whitespace', text: '    abc', width: 2, expected: ['    a', 'bc'] },
    { name: 'nothing for whitespace at the end', text: 'abc     ', width: 3, expected: ['abc     '] },
    { name: 'by the width of a tab', text: 'a\tb c', width: 5, expected: ['a\tb', ' c'] },
  ])('splits $name', ({ text, width, expected }) => {
    const lineSegments = wrapText(text, renderText(text, 0, settings), width);
    assert.deepEqual(
      lineSegments.map(([start, end]) => text.slice(start, end)),
      expected,
    );
  });
});

describe('wrapLabel', () => {
  testFor([
    { name: 'nothing that fits', text: 'one.two', width: 7, expected: ['one.two'] },
    {
      name: 'after the last dot that leaves room for a `\\`',
      text: 'one.two.three',
      width: 8,
      expected: ['one.', 'two.', 'three'],
    },
    { name: 'anywhere without a dot', text: 'abcdefgh', width: 5, expected: ['abcd', 'ef', 'gh'] },
    { name: 'without splitting a surrogate pair', text: 'ab\u{20000}cd', width: 4, expected: ['ab\u{20000}', 'cd'] },
    {
      name: 'without splitting a letter from its accent',
      text: '1234o\u0301567',
      width: 6,
      expected: ['1234', 'o\u03015', '67'],
    },
  ])('splits $name', ({ text, width, expected }) => {
    const ranges = wrapLabel(text, renderText(text, 0, settings).columns, width, 2);
    assert.deepEqual(
      ranges.map(([start, end]) => text.slice(start, end)),
      expected,
    );
  });
});
