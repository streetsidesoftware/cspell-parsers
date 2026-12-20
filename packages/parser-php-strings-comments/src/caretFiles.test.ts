import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('php-strings-comments'), new URL('../fixtures/php/', import.meta.url));
