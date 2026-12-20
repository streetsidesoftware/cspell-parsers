import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import { annotateLines } from './annotate.ts';
import type { Annotation } from './types.ts';

const settings = {
  tabWidth: 4,
  replacements: undefined,
  annotationsPerSourceLine: 0,
  showMask: false,
  lineWrappingWidth: Infinity,
  labelMarginWidth: 0,
  lineNumberMarginWidthAt: () => 0,
};

describe('annotateLines', () => {
  test('gives every source line, with no rows when nothing covers it', () => {
    assert.deepEqual(annotate('a\n\nb \n', []), [
      { lineSegments: [{ text: '> a', rows: [] }], hasMarks: false },
      { lineSegments: [{ text: '>', rows: [] }], hasMarks: false },
      { lineSegments: [{ text: '> b', rows: [] }], hasMarks: false },
    ]);
  });

  test('gives each line segment of a wrapped line its own rows', () => {
    const annotations: Annotation[] = [
      { range: [0, 2], labels: ['x'] },
      { range: [3, 5], labels: ['y'] },
    ];
    const lines = annotateLines('ab cd', annotations, { ...settings, lineWrappingWidth: 7, labelMarginWidth: 2 });
    assert.deepEqual(
      [...lines],
      [
        {
          lineSegments: [
            { text: '> ab', rows: ['# ^^ x'] },
            { text: '|  cd', rows: ['#  ^^ y'] },
          ],
          hasMarks: true,
        },
      ],
    );
  });

  test('gives nothing for an empty source', () => {
    assert.deepEqual(annotate('', [{ range: [0, 0], labels: ['x'] }]), []);
  });

  testFor<{ name: string; source: string; annotation: Partial<Annotation>; expected: string[][] }>([
    { name: 'part of a line', source: 'abcd', annotation: { range: [1, 3] }, expected: [['#  ^^ x']] },
    { name: 'an empty range', source: 'ab', annotation: { range: [2, 2] }, expected: [['#   ^ x']] },
    { name: 'an empty range before CRLF', source: 'a\r\nb', annotation: { range: [1, 1] }, expected: [['#  ^ x'], []] },
    {
      name: 'an empty range after the last line break',
      source: 'a\n',
      annotation: { range: [2, 2] },
      expected: [['#  ^ x']],
    },
    { name: 'only a line break', source: 'a\nb', annotation: { range: [1, 2] }, expected: [['#  ^ x'], []] },
    { name: 'only the CR of a CRLF', source: 'a\r\nb', annotation: { range: [1, 2] }, expected: [['#  ^ x'], []] },
    {
      name: 'a range that ends with line breaks',
      source: 'a\n\nb',
      annotation: { range: [0, 3] },
      expected: [['# ^ x'], [], []],
    },
    {
      name: 'a range that starts with a line break',
      source: 'a\nb',
      annotation: { range: [1, 3] },
      expected: [[], ['# ^ x']],
    },
    {
      name: 'a range over an empty line',
      source: 'a\n\nb',
      annotation: { range: [0, 4] },
      expected: [['# ^ \\'], [], ['# ^ x']],
    },
    {
      name: 'skipped characters on each line',
      source: '-a-\n-b-',
      annotation: { range: [0, 7], text: 'a\nb', map: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0] },
      expected: [['# -^- \\'], ['# -^- x']],
    },
    {
      name: 'characters dropped between emitted ones',
      source: 'a-b',
      annotation: { range: [0, 3], text: 'ab', map: [1, 1, 1, 0, 1, 1] },
      expected: [['# ^^^ x', '= ab']],
    },
    {
      name: 'a line where nothing is emitted',
      source: '--\na',
      annotation: { range: [0, 4], text: 'a', map: [3, 0, 1, 1] },
      expected: [['# -- \\'], ['# ^ x']],
    },
    {
      name: 'one span over several lines',
      source: 'ab\ncd',
      annotation: { range: [0, 5], text: 'X' },
      expected: [['# ^^ \\', '= X'], ['# ^^ x']],
    },
  ])('marks $name', ({ source, annotation, expected }) => {
    assert.deepEqual(rowsOf(source, [{ range: [0, 0], labels: ['x'], ...annotation }]), expected);
  });

  test('leaves out every CRLF that a range ends with', () => {
    assert.deepEqual(rowsOf('a\r\n\r\nb', [{ range: [0, 5], labels: ['x'] }]), [['# ^ x'], [], []]);
  });

  test('places marks by the columns of the rendered line', () => {
    assert.deepEqual(rowsOf('\t\u{1f600}x', [{ range: [3, 4], labels: ['x'] }]), [['#      ^ x']]);
  });

  test('writes the labels, then the attributes, then the transformed text', () => {
    const annotation: Annotation = { range: [1, 2], text: 'B', labels: ['x', 'y'], attributes: { b: '1', a: '2' } };
    assert.deepEqual(rowsOf('ab', [annotation]), [['#  ^ x y', '#    b: 1', '#    a: 2', '=  B']]);
  });

  test('shows special characters in labels and attributes as symbols', () => {
    const annotation: Annotation = { range: [0, 1], labels: ['a\tb'], attributes: { '\u200b': '\n' } };
    assert.deepEqual(rowsOf('a', [annotation]), [['# ^ a   b', '#   \u2b1a: \u240a']]);
  });

  test('puts transformed text under the first caret, with tab stops counted from the start of the line', () => {
    const annotation: Annotation = { range: [0, 2], text: 'x\tB', map: [1, 0, 1, 3], labels: ['x'] };
    assert.deepEqual(rowsOf('-b', [annotation]), [['# -^ x', '=  x  B']]);
  });

  test('keeps the rows of each annotation together, in the order given', () => {
    const annotations: Annotation[] = [
      { range: [1, 2], text: 'B', labels: ['second'] },
      { range: [0, 2], labels: ['first'] },
    ];
    assert.deepEqual(rowsOf('ab', annotations), [['#  ^ second', '=  B', '# ^^ first']]);
  });

  test('puts each transformed line under the line where it starts', () => {
    const annotation: Annotation = {
      range: [0, 8],
      text: 'A\nb\nC',
      map: [2, 1, 1, 1, 1, 1, 1, 1, 3, 1],
      labels: ['x'],
    };
    assert.deepEqual(rowsOf('aa\nb\ncc.', [annotation]), [['# ^^ \\', '= A'], ['# ^ \\'], ['# ^^^ x', '= C']]);
  });

  test('moves transformed text to the next line with a caret', () => {
    const annotation: Annotation = { range: [0, 4], text: ' a', map: [1, 0, 1, 1, 1, 1, 1, 0], labels: ['x'] };
    assert.deepEqual(rowsOf('"\na"', [annotation]), [['# - \\'], ['# ^- x', '=  a']]);
  });

  test('writes every transformed line that waited for a caret', () => {
    const map = [1, 0, 1, 1, 1, 0, 1, 1, 0, 0, 1, 1];
    const annotation: Annotation = { range: [0, 5], text: '_\nB', map, labels: ['x'] };
    assert.deepEqual(rowsOf('"\n"\nb', [annotation]), [['# - \\'], ['# - \\'], ['# ^ x', '= _', '= B']]);
  });

  test('puts transformed text under the first mark when no line has a caret', () => {
    const annotation: Annotation = { range: [1, 3], text: ';', map: [2, 0, 0, 1], labels: ['x'] };
    assert.deepEqual(rowsOf('abc', [annotation]), [['#  -- x', '=  ;']]);
  });

  test('reads one annotation past those that start on the line it returns', () => {
    const read: string[] = [];
    const annotations = recordReads(
      [
        { range: [0, 1], labels: ['a'] },
        { range: [2, 3], labels: ['b'] },
        { range: [4, 5], labels: ['c'] },
      ],
      read,
    );
    const lines = annotateLines('a\nb\nc', annotations, settings);
    assert.deepEqual(read, []);
    lines.next();
    assert.deepEqual(read, ['a', 'b']);
    lines.next();
    assert.deepEqual(read, ['a', 'b', 'c']);
  });
});

function annotate(source: string, annotations: Annotation[]) {
  return [...annotateLines(source, annotations, settings)];
}

/** Returns the rows under each source line. */
function rowsOf(source: string, annotations: Annotation[]): string[][] {
  return annotate(source, annotations).map(({ lineSegments }) => lineSegments.flatMap(({ rows }) => rows));
}

function* recordReads(annotations: Annotation[], read: string[]): Generator<Annotation> {
  for (const annotation of annotations) {
    read.push(...annotation.labels);
    yield annotation;
  }
}
