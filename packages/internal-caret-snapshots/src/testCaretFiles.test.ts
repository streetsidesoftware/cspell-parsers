import { plugin } from './test/plugin.ts';
import { testCaretFiles } from './testCaretFiles.ts';

testCaretFiles(plugin.getParser('words'), new URL('../fixtures/', import.meta.url));
