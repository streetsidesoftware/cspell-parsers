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
  assertUsage(modulePath && files.length, `Give a plugin module and at least one source file.\n\n${HELP}`);

  const parser = selectParser(await loadPlugin(modulePath), values.parser);
  const snapshots: { caretFile: string; snapshot: string }[] = [];
  for (const file of files) {
    const content = await fs.readFile(file, 'utf8').catch(throwUsageError);
    snapshots.push({ caretFile: file + CARET_EXTENSION, snapshot: caretSnapshot(parser, content, file) });
  }

  // Every file is read and parsed before the first one is written.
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
  assertUsage(module.plugin, 'The plugin module must export `plugin`.');
  return module.plugin;
}

function selectParser(plugin: IPlugin, name: string | undefined): IParser {
  const names = plugin.parserNames();
  const choices = names.join(', ');
  assertUsage(
    name !== undefined || names.length === 1,
    `Choose one of the plugin's parsers with --parser: ${choices}.`,
  );
  const selected = name ?? names[0];
  assertUsage(plugin.hasParser(selected), `The --parser option must name a parser of the plugin: ${choices}.`);
  return plugin.getParser(selected);
}

function assertUsage(condition: unknown, message: string): asserts condition {
  if (!condition) throw new UsageError(message);
}

function throwUsageError(error: unknown): never {
  throw new UsageError(error instanceof Error ? error.message : String(error), { cause: error });
}
