import { plugin } from './test/plugin.ts';
import { testCaretFiles } from './testCaretFiles.ts';

// `README.md` and `skipped.txt` have no caret file, so in CI the test fails if one of them isn't skipped.
testCaretFiles(plugin.getParser('words'), new URL('../fixtures/', import.meta.url), { skip: ['skipped.txt'] });
