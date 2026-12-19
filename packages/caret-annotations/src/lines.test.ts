import { describe, expect, it } from 'vitest';

import { splitLines } from './lines.ts';

describe('splitLines', () => {
  it.each([
    { name: 'an empty text', text: '', expected: [] },
    { name: 'a text without a line break', text: 'ab', expected: [{ start: 0, end: 2, next: 2 }] },
    {
      name: 'LF',
      text: 'ab\nc',
      expected: [
        { start: 0, end: 2, next: 3 },
        { start: 3, end: 4, next: 4 },
      ],
    },
    {
      name: 'CRLF',
      text: 'ab\r\nc',
      expected: [
        { start: 0, end: 2, next: 4 },
        { start: 4, end: 5, next: 5 },
      ],
    },
    { name: 'a trailing LF', text: 'ab\n', expected: [{ start: 0, end: 2, next: 3 }] },
    { name: 'a trailing CRLF', text: 'ab\r\n', expected: [{ start: 0, end: 2, next: 4 }] },
    { name: 'only LF', text: '\n', expected: [{ start: 0, end: 0, next: 1 }] },
    { name: 'only CRLF', text: '\r\n', expected: [{ start: 0, end: 0, next: 2 }] },
    {
      name: 'empty lines',
      text: '\n\r\n\n',
      expected: [
        { start: 0, end: 0, next: 1 },
        { start: 1, end: 1, next: 3 },
        { start: 3, end: 3, next: 4 },
      ],
    },
    { name: 'a lone CR', text: 'a\rb\r', expected: [{ start: 0, end: 4, next: 4 }] },
    { name: 'a lone CR before CRLF', text: 'a\r\r\n', expected: [{ start: 0, end: 2, next: 4 }] },
    { name: 'other line separators', text: 'a\u0085\u2028\u2029b', expected: [{ start: 0, end: 5, next: 5 }] },
  ])('splits $name', ({ text, expected }) => {
    expect([...splitLines(text)]).toEqual(expected);
  });
});
