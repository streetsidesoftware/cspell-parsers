import assert from 'node:assert/strict';
import { describe } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import { splitLines } from './lines.ts';

describe('splitLines', () => {
  testFor([
    { name: 'an empty text', text: '', expected: [] },
    { name: 'a text without a line break', text: 'ab', expected: [{ range: [0, 2], nextLineStart: 2 }] },
    {
      name: 'LF',
      text: 'ab\nc',
      expected: [
        { range: [0, 2], nextLineStart: 3 },
        { range: [3, 4], nextLineStart: 4 },
      ],
    },
    {
      name: 'CRLF',
      text: 'ab\r\nc',
      expected: [
        { range: [0, 2], nextLineStart: 4 },
        { range: [4, 5], nextLineStart: 5 },
      ],
    },
    { name: 'a trailing LF', text: 'ab\n', expected: [{ range: [0, 2], nextLineStart: 3 }] },
    { name: 'a trailing CRLF', text: 'ab\r\n', expected: [{ range: [0, 2], nextLineStart: 4 }] },
    { name: 'only LF', text: '\n', expected: [{ range: [0, 0], nextLineStart: 1 }] },
    { name: 'only CRLF', text: '\r\n', expected: [{ range: [0, 0], nextLineStart: 2 }] },
    {
      name: 'empty lines',
      text: '\n\r\n\n',
      expected: [
        { range: [0, 0], nextLineStart: 1 },
        { range: [1, 1], nextLineStart: 3 },
        { range: [3, 3], nextLineStart: 4 },
      ],
    },
    { name: 'a lone CR', text: 'a\rb\r', expected: [{ range: [0, 4], nextLineStart: 4 }] },
    { name: 'a lone CR before CRLF', text: 'a\r\r\n', expected: [{ range: [0, 2], nextLineStart: 4 }] },
    { name: 'other line separators', text: 'a\u0085\u2028\u2029b', expected: [{ range: [0, 5], nextLineStart: 5 }] },
  ])('splits $name', ({ text, expected }) => {
    assert.deepEqual([...splitLines(text)], expected);
  });
});
