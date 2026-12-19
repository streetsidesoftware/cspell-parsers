import type { ParsedText } from '@cspell/cspell-types';
import type { IParser } from '@internal/utils';
import { createPlugin, createPluginParserWithFilterTags } from '@internal/utils';

function* parsedTexts(content: string): Generator<ParsedText> {
  for (const { 0: source, index } of content.matchAll(/&amp;|\w+/g)) {
    const range = [index, index + source.length] as const;
    if (source === '&amp;') yield { text: '&', range, map: [5, 1], tags: { entity: true } };
    else if (/^\d+$/.test(source)) yield { text: source, range, tags: { number: true } };
    else yield { text: source, range, tags: { word: true, 'word.upper': source === source.toUpperCase() } };
  }
}

/**
 * Emits words, numbers, and `&amp;` as `&`.
 *
 * Numbers are disabled by default.
 */
const parser: IParser = createPluginParserWithFilterTags({
  name: 'words',
  parse: (content, filename) => ({ content, filename, parsedTexts: parsedTexts(content) }),
  supportedFileTypes: ['plaintext'],
  tags: { entity: true, number: false, word: true, 'word.upper': true },
});

export const plugin = createPlugin({ name: 'words', parsers: [parser] });
