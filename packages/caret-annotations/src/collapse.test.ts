import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import type { AnnotatedLine } from './annotate.ts';
import type { SegmentRow } from './collapse.ts';
import { segmentRows } from './collapse.ts';

const defaults = { collapse: true, contextLines: 1, omittedLinesBefore: 0 };

describe('segmentRows', () => {
  // In `lines`, an uppercase letter is a line with a row under it.
  testFor([
    { name: 'nothing for no lines', lines: '', settings: {}, expected: '' },
    { name: 'a single line without rows', lines: 'a', settings: {}, expected: 'a' },
    { name: 'a marker for two lines without rows', lines: 'ab', settings: {}, expected: '@@ 2 lines @@' },
    { name: 'the rows below their line', lines: 'A', settings: {}, expected: 'A,# A' },
    {
      name: 'one line of context on each side',
      lines: 'abcDefg',
      settings: {},
      expected: '@@ 2 lines @@,c,D,# D,e,@@ 2 lines @@',
    },
    { name: 'a run of one line instead of a marker', lines: 'abCde', settings: {}, expected: 'a,b,C,# C,d,e' },
    { name: 'shared context once', lines: 'AbC', settings: {}, expected: 'A,# A,b,C,# C' },
    { name: 'a run of one line between context', lines: 'AbcdE', settings: {}, expected: 'A,# A,b,c,d,E,# E' },
    {
      name: 'a run of two lines between context',
      lines: 'AbcdeF',
      settings: {},
      expected: 'A,# A,b,@@ 2 lines @@,e,F,# F',
    },
    {
      name: 'no context',
      lines: 'abCde',
      settings: { contextLines: 0 },
      expected: '@@ 2 lines @@,C,# C,@@ 2 lines @@',
    },
    {
      name: 'more context',
      lines: 'abcdEfghi',
      settings: { contextLines: 2 },
      expected: '@@ 2 lines @@,c,d,E,# E,f,g,@@ 2 lines @@',
    },
    { name: 'more context than there are lines', lines: 'aBc', settings: { contextLines: 9 }, expected: 'a,B,# B,c' },
    {
      name: 'every line when disabled',
      lines: 'abcDefg',
      settings: { collapse: false },
      expected: 'a,b,c,D,# D,e,f,g',
    },
    {
      name: 'a marker for a missing line',
      lines: 'A',
      settings: { omittedLinesBefore: 1 },
      expected: '@@ 1 line @@,A,# A',
    },
    {
      name: 'a marker for missing lines alone',
      lines: '',
      settings: { omittedLinesBefore: 4 },
      expected: '@@ 4 lines @@',
    },
    {
      name: 'missing lines before context',
      lines: 'aB',
      settings: { omittedLinesBefore: 2 },
      expected: '@@ 2 lines @@,a,B,# B',
    },
    {
      name: 'one marker for missing lines and one omitted line',
      lines: 'abC',
      settings: { omittedLinesBefore: 2 },
      expected: '@@ 3 lines @@,b,C,# C',
    },
    {
      name: 'one marker for a missing line and the whole source',
      lines: 'a',
      settings: { omittedLinesBefore: 1 },
      expected: '@@ 2 lines @@',
    },
    {
      name: 'missing lines when disabled',
      lines: 'ab',
      settings: { omittedLinesBefore: 3, collapse: false },
      expected: '@@ 3 lines @@,a,b',
    },
  ])('writes $name', ({ lines, settings, expected }) => {
    const rows = [...segmentRows(annotatedLines(lines), { ...defaults, ...settings })];
    assert.equal(rows.map((row) => row.text).join(','), expected);
  });

  // A row is shown as its line's index, with a `>` for a source line.
  testFor([
    { name: 'a line and its rows', lines: 'aBc', settings: {}, expected: '0>,1>,1,2>' },
    { name: 'markers, by the last line they omit', lines: 'abcDefg', settings: {}, expected: '1,2>,3>,3,4>,6' },
    { name: 'a run of one line', lines: 'AbcdE', settings: {}, expected: '0>,0,1>,2>,3>,4>,4' },
    { name: 'a marker for missing lines', lines: 'A', settings: { omittedLinesBefore: 5 }, expected: '-1,0>,0' },
    { name: 'a marker without any lines', lines: '', settings: { omittedLinesBefore: 5 }, expected: '-1' },
    {
      name: 'a marker for missing and omitted lines',
      lines: 'abC',
      settings: { omittedLinesBefore: 5 },
      expected: '0,1>,2>,2',
    },
  ])('gives the line of $name', ({ lines, settings, expected }) => {
    const rows = [...segmentRows(annotatedLines(lines), { ...defaults, ...settings })];
    assert.equal(rows.map((row) => `${row.lineIndex}${row.hasLineNumber ? '>' : ''}`).join(','), expected);
  });

  test('numbers only the first line segment of a wrapped line', () => {
    const lineSegments = [
      { text: 'a', rows: ['# a'] },
      { text: 'b', rows: ['# b'] },
    ];
    const rows = [...segmentRows([{ lineSegments, hasMarks: true }], defaults)];
    assert.deepEqual(
      rows.map(({ text, hasLineNumber }) => [text, hasLineNumber]),
      [
        ['a', true],
        ['# a', false],
        ['b', false],
        ['# b', false],
      ],
    );
  });

  test('writes a line and its rows before it reads the next line', () => {
    const read: string[] = [];
    const written = segmentRows(recordReads(annotatedLines('aBcdE'), read), defaults);
    assert.deepEqual(
      take(written, 3).map((row) => row.text),
      ['a', 'B', '# B'],
    );
    assert.deepEqual(read, ['a', 'B']);
  });
});

function annotatedLines(letters: string): AnnotatedLine[] {
  return [...letters].map((letter) => {
    const hasMarks = /[A-Z]/.test(letter);
    return { lineSegments: [{ text: letter, rows: hasMarks ? [`# ${letter}`] : [] }], hasMarks };
  });
}

function* recordReads(lines: AnnotatedLine[], read: string[]): Generator<AnnotatedLine> {
  for (const line of lines) {
    read.push(line.lineSegments[0].text);
    yield line;
  }
}

function take(values: Generator<SegmentRow>, count: number): SegmentRow[] {
  return Array.from({ length: count }, () => values.next().value);
}
