import { describe, expect, it } from 'vitest';

import { packageName } from './index.ts';

describe('index', () => {
  it('exports the package name', () => {
    expect(packageName).toBe('@streetsidesoftware/caret-annotations');
  });
});
