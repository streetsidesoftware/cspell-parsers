import assert from 'node:assert/strict';
import { describe } from 'node:test';

import { testFor } from '@streetsidesoftware/test-each';

import { maskLine } from './mask.ts';

describe('maskLine', () => {
  // In `emitted`, an `x` is a character that an annotation emits.
  testFor([
    { name: 'nothing when everything is emitted', text: 'ab', emitted: 'xx', expected: '  ' },
    { name: 'text that is not emitted', text: 'abc', emitted: ' x ', expected: '- -' },
    { name: 'whitespace between masked text', text: 'a  b', emitted: '    ', expected: '----' },
    { name: 'no whitespace next to emitted text', text: 'a b c', emitted: '  x  ', expected: '-   -' },
    { name: 'no indentation', text: '  a', emitted: '   ', expected: '  -' },
    { name: 'no whitespace at the end', text: 'a  ', emitted: '   ', expected: '-  ' },
    { name: 'no emitted whitespace', text: 'a b', emitted: ' x ', expected: '- -' },
    { name: 'nothing for only whitespace', text: '  ', emitted: '  ', expected: '  ' },
  ])('shows $name', ({ text, emitted, expected }) => {
    const mask = maskLine(
      text,
      [...emitted].map((char) => char === 'x'),
    );
    assert.equal(mask.map((isShown) => (isShown ? '-' : ' ')).join(''), expected);
  });
});
