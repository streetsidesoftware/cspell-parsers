import { describe, expect, it } from 'vitest';

import * as api from './index.ts';

describe('index', () => {
  it('exports only caretText', () => {
    expect(Object.keys(api)).toEqual(['caretText']);
  });

  it('exports a working caretText', () => {
    const annotation: api.Annotation = { range: [0, 1], labels: ['letter'] };
    const replacements: api.ReplacementMap = new Map([['a', 'b']]);
    const options: api.CaretTextOptions = { replacements };
    expect(api.caretText('a', [annotation], options)).toBe('> b\n# ^ letter\n');
  });
});
