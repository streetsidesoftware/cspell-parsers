import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import Path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const bin = Path.join(import.meta.dirname, 'bin.ts');
const fixtures = Path.join(import.meta.dirname, '../fixtures');
const onePlugin = Path.join(import.meta.dirname, 'test/plugin.ts');
const twoParsers = Path.join(import.meta.dirname, 'test/twoParsers.ts');

let dir: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(Path.join(os.tmpdir(), 'caret-snapshots-'));
  await fs.mkdir(Path.join(dir, 'src'));
  await fs.copyFile(Path.join(fixtures, 'words.txt'), Path.join(dir, 'src/words.txt'));
});

afterEach(() => fs.rm(dir, { recursive: true }));

/** Runs the command in plain Node, as a package does. */
function run(args: string[], cwd = dir) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' });
  return { status, stdout, stderr };
}

function read(path: string): Promise<string> {
  return fs.readFile(Path.join(dir, path), 'utf8');
}

describe('caret-snapshots', () => {
  it('writes the same file as the one stored by the test of the library, from any directory', async () => {
    const stored = await fs.readFile(Path.join(fixtures, 'words.txt.caret'), 'utf8');

    expect(run([onePlugin, 'src/words.txt']).status).toBe(0);
    expect(await read('src/words.txt.caret')).toBe(stored);

    await fs.rm(Path.join(dir, 'src/words.txt.caret'));
    expect(run([onePlugin, 'words.txt'], Path.join(dir, 'src')).status).toBe(0);
    expect(await read('src/words.txt.caret')).toBe(stored);
  });

  it('writes a file for each source, and skips caret files', async () => {
    await fs.writeFile(Path.join(dir, 'src/b.txt'), 'b\n');
    await fs.writeFile(Path.join(dir, 'src/old.txt.caret'), 'old\n');
    expect(run([onePlugin, 'src/words.txt', 'src/b.txt', 'src/old.txt.caret']).status).toBe(0);
    expect((await fs.readdir(Path.join(dir, 'src'))).sort()).toEqual([
      'b.txt',
      'b.txt.caret',
      'old.txt.caret',
      'words.txt',
      'words.txt.caret',
    ]);
  });

  it('uses the parser chosen by name', async () => {
    expect(run(['--parser', 'numbers', twoParsers, 'src/words.txt']).status).toBe(0);
    expect(await read('src/words.txt.caret')).toContain('^^ number');
  });

  it.each([
    ['a missing choice of parser', [twoParsers, 'src/words.txt'], 'Choose one with --parser: words, numbers.'],
    [
      'an unknown parser',
      ['--parser', 'nope', twoParsers, 'src/words.txt'],
      'must name a parser of the plugin: words, numbers.',
    ],
    ['a module without a plugin', [bin.replace('bin.ts', 'index.ts'), 'src/words.txt'], 'must export `plugin`'],
    ['no source files', [onePlugin], 'at least one source file'],
    ['a missing plugin module', ['missing.js', 'src/words.txt'], "no such file or directory, access 'missing.js'"],
    [
      'a missing source file',
      [onePlugin, 'src/words.txt', 'missing.txt'],
      "no such file or directory, open 'missing.txt'",
    ],
    ['a directory as a source file', [onePlugin, 'src/words.txt', 'src'], 'EISDIR'],
    ['an unknown option', ['--nope'], '--nope'],
  ])('reports %s', async (_, args, message) => {
    const { status, stderr } = run(args);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
    expect(stderr).not.toContain('    at ');
    expect(await fs.readdir(Path.join(dir, 'src'))).toEqual(['words.txt']);
  });

  it('shows the help', () => {
    expect(run(['--help']).stdout).toContain('Usage: caret-snapshots');
  });
});
