import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import type { AnnotatedLine } from './annotate.ts';
import { writeLines } from './collapse.ts';

const defaults = { collapse: true, contextLines: 1, omittedLinesBefore: 0 };

describe('writeLines', () => {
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
    assert.equal([...writeLines(annotatedLines(lines), { ...defaults, ...settings })].join(','), expected);
  });

  test('writes a line and its rows before it reads the next line', () => {
    const read: string[] = [];
    const written = writeLines(recordReads(annotatedLines('aBcdE'), read), defaults);
    assert.deepEqual(take(written, 3), ['a', 'B', '# B']);
    assert.deepEqual(read, ['a', 'B']);
  });
});

function annotatedLines(letters: string): AnnotatedLine[] {
  return [...letters].map((letter) => ({ sourceLine: letter, rows: /[A-Z]/.test(letter) ? [`# ${letter}`] : [] }));
}

function* recordReads(lines: AnnotatedLine[], read: string[]): Generator<AnnotatedLine> {
  for (const line of lines) {
    read.push(line.sourceLine);
    yield line;
  }
}

function take(values: Generator<string>, count: number): string[] {
  return Array.from({ length: count }, () => values.next().value);
}
