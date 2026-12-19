import fs from 'node:fs';
import { join } from 'node:path';

import { caretSnapshot } from '@internal/caret-snapshots';
import { expect, test } from 'vitest';

import { plugin } from './plugin.ts';

const parser = plugin.getParser('csharp-strings-comments');

const fixturesDir = join(import.meta.dirname, '../fixtures');
const files = fs.readdirSync(fixturesDir);
const fixtures = files.filter((name) => !name.endsWith('.caret'));

test('each fixture has a caret file, and each caret file has a fixture', () => {
  const caretFiles = files.filter((name) => name.endsWith('.caret'));
  expect(caretFiles.sort()).toEqual(fixtures.map((name) => `${name}.caret`).sort());
});

test.each(fixtures)('the caret file of %s', async (name) => {
  const content = fs.readFileSync(join(fixturesDir, name), 'utf8');
  await expect(caretSnapshot(parser, content, name)).toMatchFileSnapshot(join(fixturesDir, `${name}.caret`));
});
