import fs from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IParser } from '@internal/utils';
import { describe, expect, test } from 'vitest';

import { CARET_EXTENSION, caretSnapshot } from './caretSnapshot.ts';

/**
 * Adds a test for each file in `folder`, which compares what `parser` emits for it with the caret file next to it.
 *
 * Another test fails when a caret file has no source file.
 */
export function testCaretFiles(parser: IParser, folder: URL): void {
  const dir = fileURLToPath(folder);
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  const sources = files.filter((name) => !name.endsWith(CARET_EXTENSION));

  describe(`caret files of ${parser.name}`, () => {
    test.each(sources)('%s', async (name) => {
      const content = fs.readFileSync(join(dir, name), 'utf8');
      const caretFile = join(dir, name + CARET_EXTENSION);
      await expect(caretSnapshot(parser, content, name)).toMatchFileSnapshot(caretFile);
    });

    test('every caret file has a source file', () => {
      const expected = new Set(sources.map((name) => name + CARET_EXTENSION));
      const caretFiles = files.filter((name) => name.endsWith(CARET_EXTENSION));
      expect(caretFiles.filter((name) => !expected.has(name))).toEqual([]);
    });
  });
}
