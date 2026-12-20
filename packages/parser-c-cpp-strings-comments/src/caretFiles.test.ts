import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('c-cpp-strings-comments'), new URL('../fixtures/c-cpp/', import.meta.url));
