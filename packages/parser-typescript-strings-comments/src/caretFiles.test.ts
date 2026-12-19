import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('typescript-strings-comments'), new URL('../fixtures/typescript/', import.meta.url));
testCaretFiles(plugin.getParser('javascript-strings-comments'), new URL('../fixtures/javascript/', import.meta.url));
