import fs from 'node:fs';
import Path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IParser } from '@internal/utils';
import { describe, expect, test } from 'vitest';

import { CARET_EXTENSION, caretSnapshot } from './caretSnapshot.ts';

/** The names of files that are never fixtures. */
const alwaysSkipped = ['.DS_Store', 'README.md'];

interface CaretFilesOptions {
  /** The names of more files to skip, besides `README.md` and `.DS_Store`. */
  skip?: readonly string[];
}

/**
 * Adds a test for each source file in `fixturesFolder`.
 *
 * The test compares what `parser` emits for the file with its caret file.
 *
 * `README.md`, `.DS_Store` and the files in `options.skip` don't get a test.
 *
 * One more test fails when a caret file has no source file, or its source file is skipped.
 */
export function testCaretFiles(parser: IParser, fixturesFolder: URL, options: CaretFilesOptions = {}): void {
  const skipped = new Set([...alwaysSkipped, ...(options.skip ?? [])]);
  const fixturesPath = fileURLToPath(fixturesFolder);
  const entries = fs.readdirSync(fixturesPath, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  const sources = files.filter((name) => !name.endsWith(CARET_EXTENSION) && !skipped.has(name));

  describe(`caret files of ${parser.name}`, () => {
    test.each(sources)('%s', async (name) => {
      const content = fs.readFileSync(Path.join(fixturesPath, name), 'utf8');
      const caretFile = Path.join(fixturesPath, name + CARET_EXTENSION);
      await expect(caretSnapshot(parser, content, name)).toMatchFileSnapshot(caretFile);
    });

    test('every caret file belongs to a tested file', () => {
      const expected = new Set(sources.map((name) => name + CARET_EXTENSION));
      const caretFiles = files.filter((name) => name.endsWith(CARET_EXTENSION));
      expect(caretFiles.filter((name) => !expected.has(name))).toEqual([]);
    });
  });
}
