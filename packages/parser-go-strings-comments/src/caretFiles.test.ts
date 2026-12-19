import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('go-strings-comments'), new URL('../fixtures/go/', import.meta.url));
