import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('python-strings-comments'), new URL('../fixtures/python/', import.meta.url));
