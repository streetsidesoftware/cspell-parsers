import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('csharp-strings-comments'), new URL('../fixtures/csharp/', import.meta.url));
