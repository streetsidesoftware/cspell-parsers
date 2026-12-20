import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('rust-strings-comments'), new URL('../fixtures/rust/', import.meta.url));
