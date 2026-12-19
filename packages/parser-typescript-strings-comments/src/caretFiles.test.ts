import fs from 'node:fs';
import { join } from 'node:path';

import { caretSnapshot } from '@internal/caret-snapshots';
import type { IParser } from '@internal/utils';
import { expect, test } from 'vitest';

import { plugin } from './plugin.ts';

const fixturesDir = join(import.meta.dirname, '../fixtures');
const files = fs.readdirSync(fixturesDir);
const fixtures = files.filter((name) => !name.endsWith('.caret'));

test('each fixture has a caret file, and each caret file has a fixture', () => {
  const caretFiles = files.filter((name) => name.endsWith('.caret'));
  expect(caretFiles.sort()).toEqual(fixtures.map((name) => `${name}.caret`).sort());
});

test.each(fixtures)('the caret file of %s', async (name) => {
  const content = fs.readFileSync(join(fixturesDir, name), 'utf8');
  await expect(caretSnapshot(parserFor(name), content, name)).toMatchFileSnapshot(join(fixturesDir, `${name}.caret`));
});

function parserFor(name: string): IParser {
  return plugin.getParser(name.endsWith('.jsx') ? 'javascript-strings-comments' : 'typescript-strings-comments');
}
