import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import { readTransform } from './transform.ts';
import type { Annotation } from './types.ts';

describe('readTransform: emittedRanges', () => {
  testFor<{ name: string; range: [number, number]; text?: string; map?: number[]; expected: number[][] }>([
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
    const { emittedRanges } = readTransform('abcdefgh', { range, text, map, labels: [] });
    assert.deepEqual(emittedRanges, expected);
  });
});

describe('readTransform: transformedLines', () => {
  testFor<{ name: string; text?: string; map?: number[] }>([
    { name: 'without text' },
    { name: 'for the same text', text: 'ab\ncd' },
    { name: 'for skipped ends', text: 'b\nc', map: [1, 0, 3, 3, 1, 0] },
    { name: 'for an empty text', text: '' },
  ])('gives nothing $name', ({ text, map }) => {
    assert.deepEqual(transformedLines('ab\ncd', text, map), []);
  });

  test('gives the source offset where each transformed line starts', () => {
    assert.deepEqual(transformedLines('ab\ncd\nef', 'AB\ncd\nEF'), [
      { sourceStart: 0, text: 'AB' },
      { sourceStart: 6, text: 'EF' },
    ]);
  });

  test('applies a 0, 0 pair only to the pair after it', () => {
    assert.deepEqual(transformedLines('a\nb\nc', 'A\nb\nc', [0, 0, 1, 1, 4, 4]), [{ sourceStart: 0, text: 'A' }]);
  });

  test('counts offsets from the start of the source, not of the range', () => {
    const annotation: Annotation = { range: [3, 5], text: 'X', labels: [] };
    assert.deepEqual(readTransform('ab\ncd', annotation).transformedLines, [{ sourceStart: 3, text: 'X' }]);
  });

  testFor([
    { name: 'a character dropped in the middle', source: 'abc', text: 'ac', map: [1, 1, 1, 0, 1, 1] },
    { name: 'inserted text', source: 'ab', text: 'axb', map: [1, 1, 0, 1, 1, 1] },
    { name: 'inserted text that equals skipped text after it', source: '-a', text: '-a', map: [0, 1, 1, 0, 1, 1] },
    { name: 'inserted text that equals skipped text before it', source: 'a-', text: 'a-', map: [1, 1, 1, 0, 0, 1] },
    { name: 'joined lines', source: 'a\nb', text: 'a b', map: [1, 1, 1, 1, 1, 1] },
    { name: 'a line break that the source does not have', source: 'a;b', text: 'a\nb', map: [1, 1, 1, 1, 1, 1] },
    { name: 'a line break from the middle of a later line', source: 'a\nb;c', text: 'a b\nc', map: [5, 5] },
    { name: 'a pair marked as transformed that holds two lines', source: 'a\nb', text: 'A\nB', map: [0, 0, 3, 3] },
    { name: 'a last pair marked as transformed and left out', source: 'a\nb', text: 'A\nB', map: [0, 0] },
    { name: 'a line break next to one that is dropped', source: 'a;\nb', text: 'a\nb', map: [1, 1, 1, 1, 1, 0, 1, 1] },
    { name: 'a line break whose pair adds text', source: 'a\nb', text: 'a\n b', map: [1, 1, 1, 2, 1, 1] },
    { name: 'a trailing line break that is added', source: 'a', text: 'a\n', map: [1, 1, 0, 1] },
    { name: 'a trailing line break when the source has one in the middle', source: 'a\nb', text: 'a\n', map: [] },
  ])('keeps $name in one line', ({ source, text, map }) => {
    assert.deepEqual(transformedLines(source, text, map), [{ sourceStart: 0, text }]);
  });

  test('leaves out the line break that a transformed line ends at', () => {
    assert.deepEqual(transformedLines('a&amp;b\r\n', 'a&b\n'), [{ sourceStart: 0, text: 'a&b' }]);
  });

  testFor([
    { name: 'a backslash dropped with the line break', source: 'a\\\nb', text: 'a\nb', map: [1, 1, 2, 1, 1, 1] },
    { name: 'spaces dropped with the line break', source: 'a  \nb', text: 'a\nb', map: [1, 1, 3, 1, 1, 1] },
    { name: 'indentation dropped with the line break', source: 'a\n  b', text: 'a\nb', map: [1, 1, 3, 1, 1, 1] },
    { name: 'CRLF that becomes LF', source: 'a\r\nb', text: 'a\nb', map: [1, 1, 2, 1, 1, 1] },
    { name: 'text skipped before the line break', source: 'a-\nb', text: 'a\nb', map: [1, 1, 1, 0, 1, 1, 1, 1] },
    {
      name: 'text skipped before CRLF that becomes LF',
      source: 'a-\r\nb',
      text: 'a\nb',
      map: [1, 1, 1, 0, 2, 1, 1, 1],
    },
  ])('ignores $name', ({ source, text, map }) => {
    assert.deepEqual(transformedLines(source, text, map), []);
  });

  testFor([
    { name: 'spaces dropped between words', source: 'a  b\n', text: 'a b\n', map: [] },
    { name: 'spaces dropped at the end of a line without a map', source: 'a  \n', text: 'a\n', map: [] },
    { name: 'CRLF that becomes LF without a map', source: 'a\r\n', text: 'a\n', map: [] },
    { name: 'a line in a pair marked as transformed', source: 'a\n', text: 'a\n', map: [0, 0, 2, 2] },
    { name: 'text dropped before a transformed pair', source: 'a-b\n', text: 'ab\n', map: [1, 1, 1, 0, 0, 0, 2, 2] },
  ])('notices $name', ({ source, text, map }) => {
    assert.deepEqual(transformedLines(source, text, map), [
      { sourceStart: 0, text: text.slice(0, text.indexOf('\n')) },
    ]);
  });
});

function transformedLines(source: string, text?: string, map?: number[]) {
  return readTransform(source, { range: [0, source.length], text, map, labels: [] }).transformedLines;
}
