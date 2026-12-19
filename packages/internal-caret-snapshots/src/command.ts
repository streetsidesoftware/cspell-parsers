import fs from 'node:fs/promises';
import Path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import type { IParser, IPlugin } from '@internal/utils';

import { caretSnapshot } from './caretSnapshot.ts';

const CARET_EXTENSION = '.caret';

const HELP = `Usage: caret-snapshots [options] <plugin-module> <file>...

Writes what a parser emits for each file to <file>${CARET_EXTENSION}. Files that end with ${CARET_EXTENSION} are skipped.

Arguments:
  <plugin-module>  The module that exports \`plugin\`, such as dist/plugin.js.
  <file>...        The source files to parse.

Options:
  --parser <name>  The parser to use. Required when the plugin has more than one.
  -h, --help       Show this help message.
`;

/** A mistake in how the command is used, reported without a stack trace. */
export class UsageError extends Error {}

/** Runs the command, and returns the text to show. */
export async function run(args: string[]): Promise<string> {
  const { values, positionals } = readArgs(args);
  if (values.help) return HELP;

  const [modulePath, ...paths] = positionals;
  const files = paths.filter((path) => !path.endsWith(CARET_EXTENSION));
  if (!modulePath || !files.length) {
    throw new UsageError(`Give a plugin module and at least one source file.\n\n${HELP}`);
  }

  const parser = selectParser(await loadPlugin(modulePath), values.parser);
  const written: string[] = [];
  for (const file of files) {
    const caretFile = file + CARET_EXTENSION;
    await fs.writeFile(caretFile, caretSnapshot(parser, await fs.readFile(file, 'utf8'), file));
    written.push(`Wrote: ${caretFile}\n`);
  }
  return written.join('');
}

function readArgs(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: { parser: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error), { cause: error });
  }
}

async function loadPlugin(modulePath: string): Promise<IPlugin> {
  const module = (await import(pathToFileURL(Path.resolve(modulePath)).href)) as { plugin?: IPlugin };
  if (!module.plugin) throw new UsageError('The plugin module must export `plugin`.');
  return module.plugin;
}

function selectParser(plugin: IPlugin, name: string | undefined): IParser {
  const { parsers } = plugin;
  const names = parsers.map((parser) => parser.name).join(', ');
  if (name === undefined) {
    if (parsers.length === 1) return parsers[0];
    throw new UsageError(`The plugin has more than one parser. Choose one with --parser: ${names}.`);
  }
  const parser = parsers.find((parser) => parser.name === name);
  if (!parser) throw new UsageError(`The --parser option must name a parser of the plugin: ${names}.`);
  return parser;
}
