import { expect, it } from 'vitest';

import { findProblems } from './findProblems.ts';

it('accepts a piece in its place', () => {
  expect(findProblems('one two', [{ text: 'two', range: [4, 7] }])).toEqual([]);
});

it('finds a piece that is in the wrong place', () => {
  expect(findProblems('one two', [{ text: 'one', range: [4, 7] }])).not.toEqual([]);
});
