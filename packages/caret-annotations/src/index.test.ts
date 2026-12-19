import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import * as api from './index.ts';

describe('index', () => {
  test('exports only caret', () => {
    assert.deepEqual(Object.keys(api), ['caret']);
  });

  test('exports a working caret', () => {
    const annotation: api.Annotation = { range: [0, 1], labels: ['letter'] };
    const replacements: api.ReplacementMap = new Map([['a', 'b']]);
    const options: api.CaretOptions = { replacements };
    assert.equal(api.caret('a', [annotation], options), '> b\n# ^ letter\n');
  });
});
