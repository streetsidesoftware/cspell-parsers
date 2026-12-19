import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import * as api from './index.ts';

describe('index', () => {
  test('exports only caretText', () => {
    assert.deepEqual(Object.keys(api), ['caretText']);
  });

  test('exports a working caretText', () => {
    const annotation: api.Annotation = { range: [0, 1], labels: ['letter'] };
    const replacements: api.ReplacementMap = new Map([['a', 'b']]);
    const options: api.CaretTextOptions = { replacements };
    assert.equal(api.caretText('a', [annotation], options), '> b\n# ^ letter\n');
  });
});
