import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('c-style-comments'), new URL('../fixtures/c-style/', import.meta.url));
