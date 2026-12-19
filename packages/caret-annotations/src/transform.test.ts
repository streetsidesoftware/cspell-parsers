import { describe, expect, it } from 'vitest';

import { readTransform } from './transform.ts';
import type { Annotation } from './types.ts';

describe('readTransform: emitted', () => {
  it.each<{ name: string; range: [number, number]; text?: string; map?: number[]; expected: number[][] }>([
    { name: 'the whole range without text', range: [1, 4], expected: [[1, 4]] },
    { name: 'the whole range without a map', range: [1, 4], text: 'x', expected: [[1, 4]] },
    { name: 'nothing for an empty text', range: [1, 4], text: '', expected: [] },
    {
      name: 'only the spans that become text',
      range: [1, 6],
      text: 'bd',
      map: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0],
      expected: [
        [2, 3],
        [4, 5],
      ],
    },
    { name: 'no inserted text', range: [1, 3], text: 'xbc', map: [0, 1, 2, 2], expected: [[1, 3]] },
    {
      name: 'the rest of the range when the map stops early',
      range: [0, 4],
      text: 'xcd',
      map: [2, 1],
      expected: [
        [0, 2],
        [2, 4],
      ],
    },
    {
      name: 'a span after a 0, 0 pair',
      range: [0, 2],
      text: 'ab',
      map: [1, 1, 0, 0, 1, 1],
      expected: [
        [0, 1],
        [1, 2],
      ],
    },
  ])('gives $name', ({ range, text, map, expected }) => {
    const { emitted } = readTransform('abcdefgh', { range, text, map, labels: [] });
    expect(emitted.map(({ sourceStart, sourceEnd }) => [sourceStart, sourceEnd])).toEqual(expected);
  });
});

describe('readTransform: changedLines', () => {
  it.each<{ name: string; text?: string; map?: number[] }>([
    { name: 'without text' },
    { name: 'for the same text', text: 'ab\ncd' },
    { name: 'for skipped ends', text: 'b\nc', map: [1, 0, 3, 3, 1, 0] },
    { name: 'for an empty text', text: '' },
  ])('gives nothing $name', ({ text, map }) => {
    expect(changedLines('ab\ncd', text, map)).toEqual([]);
  });

  it('gives the source offset where each changed line starts', () => {
    expect(changedLines('ab\ncd\nef', 'AB\ncd\nEF')).toEqual([
      { position: 0, text: 'AB' },
      { position: 6, text: 'EF' },
    ]);
  });

  it('applies a 0, 0 pair only to the pair after it', () => {
    expect(changedLines('a\nb\nc', 'A\nb\nc', [0, 0, 1, 1, 4, 4])).toEqual([{ position: 0, text: 'A' }]);
  });

  it('counts offsets from the start of the source, not of the range', () => {
    const annotation: Annotation = { range: [3, 5], text: 'X', labels: [] };
    expect(readTransform('ab\ncd', annotation).changedLines).toEqual([{ position: 3, text: 'X' }]);
  });

  it.each([
    { name: 'a character dropped in the middle', source: 'abc', text: 'ac', map: [1, 1, 1, 0, 1, 1] },
    { name: 'inserted text', source: 'ab', text: 'axb', map: [1, 1, 0, 1, 1, 1] },
    { name: 'joined lines', source: 'a\nb', text: 'a b', map: [1, 1, 1, 1, 1, 1] },
    { name: 'a line break that the source does not have', source: 'a;b', text: 'a\nb', map: [1, 1, 1, 1, 1, 1] },
    { name: 'a line break from the middle of a later line', source: 'a\nb;c', text: 'a b\nc', map: [5, 5] },
    { name: 'a pair marked as changed that holds two lines', source: 'a\nb', text: 'A\nB', map: [0, 0, 3, 3] },
    { name: 'a last pair marked as changed and left out', source: 'a\nb', text: 'A\nB', map: [0, 0] },
    { name: 'a line break next to one that is dropped', source: 'a;\nb', text: 'a\nb', map: [1, 1, 1, 1, 1, 0, 1, 1] },
    { name: 'a line break whose pair adds text', source: 'a\nb', text: 'a\n b', map: [1, 1, 1, 2, 1, 1] },
    { name: 'a trailing line break that is added', source: 'a', text: 'a\n', map: [1, 1, 0, 1] },
    { name: 'a trailing line break when the source has one in the middle', source: 'a\nb', text: 'a\n', map: [] },
  ])('keeps $name in one line', ({ source, text, map }) => {
    expect(changedLines(source, text, map)).toEqual([{ position: 0, text }]);
  });

  it('leaves out the line break that a changed line ends at', () => {
    expect(changedLines('a&amp;b\r\n', 'a&b\n')).toEqual([{ position: 0, text: 'a&b' }]);
  });

  it.each([
    { name: 'spaces dropped with the line break', source: 'a \t\u00a0\n', text: 'a\n', map: [] },
    { name: 'some spaces dropped with the line break', source: 'a  \n', text: 'a \n', map: [] },
    { name: 'spaces added with the line break', source: 'a\n', text: 'a \n', map: [] },
    { name: 'indentation dropped with the line break', source: 'a\n  b', text: 'a\nb', map: [1, 1, 3, 1, 1, 1] },
    { name: 'CRLF that becomes LF', source: 'a\r\nb', text: 'a\nb', map: [1, 1, 2, 1, 1, 1] },
    { name: 'text skipped before the line break', source: 'a-\nb', text: 'a\nb', map: [1, 1, 1, 0, 1, 1, 1, 1] },
    {
      name: 'text skipped before CRLF that becomes LF',
      source: 'a-\r\nb',
      text: 'a\nb',
      map: [1, 1, 1, 0, 2, 1, 1, 1],
    },
    { name: 'a blank line kept in a pair marked as changed', source: 'a\n \n', text: 'a\n \n', map: [0, 0, 4, 4] },
    { name: 'a line break in a pair marked as changed', source: 'abc\n', text: 'abc\n', map: [1, 1, 1, 1, 0, 0, 2, 2] },
    { name: 'spaces kept in a pair marked as changed', source: 'a \n', text: 'a \n', map: [0, 0, 3, 3] },
  ])('ignores $name', ({ source, text, map }) => {
    expect(changedLines(source, text, map)).toEqual([]);
  });

  it.each([
    { name: 'a backslash dropped with the line break', source: 'a\\\nb', text: 'a\nb', map: [1, 1, 2, 1, 1, 1] },
    { name: 'spaces dropped between words', source: 'a  b\n', text: 'a b\n', map: [] },
    { name: 'a form feed dropped with the line break', source: 'a\f\n', text: 'a\n', map: [] },
    { name: 'a lone CR dropped with the line break', source: 'a\r\r\n', text: 'a\n', map: [] },
    { name: 'a line separator dropped with the line break', source: 'a\u2028\n', text: 'a\n', map: [] },
    { name: 'a byte order mark dropped with the line break', source: 'a\ufeff\n', text: 'a\n', map: [] },
    { name: 'text dropped before a changed pair', source: 'a-b\n', text: 'ab\n', map: [1, 1, 1, 0, 0, 0, 2, 2] },
  ])('notices $name', ({ source, text, map }) => {
    expect(changedLines(source, text, map)).toEqual([{ position: 0, text: text.slice(0, text.indexOf('\n')) }]);
  });
});

function changedLines(source: string, text?: string, map?: number[]) {
  return readTransform(source, { range: [0, source.length], text, map, labels: [] }).changedLines;
}
