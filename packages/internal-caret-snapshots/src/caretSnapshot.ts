import Path from 'node:path';

import type { ParsedText } from '@cspell/cspell-types';
import type { IParser } from '@internal/utils';
import type { Annotation } from '@streetsidesoftware/caret-annotations';
import { caret } from '@streetsidesoftware/caret-annotations';

export const CARET_EXTENSION = '.caret';

/**
 * Returns the caret snapshot of what `parser.parse` emits for `content`.
 *
 * Its front matter names the source and the parser.
 *
 * Only the base name of `filename` is used, so the snapshot doesn't depend on where the file is.
 */
export function caretSnapshot(parser: Pick<IParser, 'name' | 'parse'>, content: string, filename: string): string {
  const name = Path.basename(filename);
  const annotations = Array.from(parser.parse(content, name).parsedTexts, toAnnotation);
  // The sort is stable, so texts that start at the same place stay in the order the parser emits them.
  annotations.sort((a, b) => a.range[0] - b.range[0]);
  return caret(content, annotations, {
    frontMatter: `source: ${name}\nparser: ${parser.name}`,
    annotationsPerSourceLine: 3,
  });
}

function toAnnotation(parsedText: ParsedText): Annotation {
  const { range, text, map, tags = {} } = parsedText;
  const labels = Object.keys(tags).filter((tag) => tags[tag]);
  return { range, text, map, labels, attributes: attributesOf(parsedText) };
}

function attributesOf(parsedText: ParsedText): Record<string, string> {
  const { scope, delegate } = parsedText;
  const attributes: Record<string, string> = {};
  if (scope) attributes.scope = scopeToString(scope);
  for (const [name, value] of Object.entries(delegate ?? {})) {
    if (value !== undefined) attributes[`delegate.${name}`] = value;
  }
  return attributes;
}

function scopeToString(scope: NonNullable<ParsedText['scope']>): string {
  if (typeof scope === 'string') return scope;
  return scope.parent ? `${scope.value} ${scopeToString(scope.parent)}` : scope.value;
}
