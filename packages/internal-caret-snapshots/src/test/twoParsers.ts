import { plugin as words } from './plugin.ts';

export const plugin = words
  .customize('two-parsers')
  .duplicateParser('words', 'numbers')
  .filterTags('numbers', { '*': false, number: true })
  .build();
