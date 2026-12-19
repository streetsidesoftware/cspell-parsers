import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('ruby-strings-comments'), new URL('../fixtures/ruby/', import.meta.url));
