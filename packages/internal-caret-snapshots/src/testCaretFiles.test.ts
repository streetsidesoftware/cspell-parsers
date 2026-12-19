import { plugin } from './test/plugin.ts';
import { testCaretFiles } from './testCaretFiles.ts';

// In CI, a file that isn't skipped fails, since it has no caret file.
testCaretFiles(plugin.getParser('words'), new URL('../fixtures/', import.meta.url), { skip: ['skipped.txt'] });
