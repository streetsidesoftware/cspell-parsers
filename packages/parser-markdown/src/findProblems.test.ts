import { expect, it } from 'vitest';

import { findProblems } from './findProblems.ts';
import { parse } from './parsers.ts';

it.each(['a\\\rb', 'a  \rb'])('accepts a hard line break written as a lone carriage return: %j', (content) => {
  const parsedTexts = [...parse(content, 'README.md').parsedTexts];
  expect(parsedTexts.map((parsedText) => parsedText.text)).toEqual(['a\nb']);
  expect(findProblems(content, parsedTexts)).toEqual([]);
});

it('finds a piece that is in the wrong place', () => {
  expect(findProblems('one two', [{ text: 'one', range: [4, 7] }])).not.toEqual([]);
});
