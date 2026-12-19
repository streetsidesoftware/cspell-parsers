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
  const snapshots: { caretFile: string; snapshot: string }[] = [];
  for (const file of files) {
    const content = await fs.readFile(file, 'utf8').catch(throwUsageError);
    snapshots.push({ caretFile: file + CARET_EXTENSION, snapshot: caretSnapshot(parser, content, file) });
  }

  // Written only once every file is read and parsed, so a failure leaves no partial result.
  let report = '';
  for (const { caretFile, snapshot } of snapshots) {
    await fs.writeFile(caretFile, snapshot);
    report += `Wrote: ${caretFile}\n`;
  }
  return report;
}

function readArgs(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: { parser: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (error) {
    throwUsageError(error);
  }
}

async function loadPlugin(modulePath: string): Promise<IPlugin> {
  // Checked apart from the import, so an error inside the module keeps its stack trace.
  await fs.access(modulePath).catch(throwUsageError);
  const module = (await import(pathToFileURL(Path.resolve(modulePath)).href)) as { plugin?: IPlugin };
  if (!module.plugin) throw new UsageError('The plugin module must export `plugin`.');
  return module.plugin;
}

function selectParser(plugin: IPlugin, name: string | undefined): IParser {
  if (name !== undefined) {
    if (plugin.hasParser(name)) return plugin.getParser(name);
    throw new UsageError(`The --parser option must name a parser of the plugin: ${plugin.parserNames().join(', ')}.`);
  }
  const { parsers } = plugin;
  if (parsers.length === 1) return parsers[0];
  throw new UsageError(
    `The plugin has more than one parser. Choose one with --parser: ${plugin.parserNames().join(', ')}.`,
  );
}

function throwUsageError(error: unknown): never {
  throw new UsageError(error instanceof Error ? error.message : String(error), { cause: error });
}
