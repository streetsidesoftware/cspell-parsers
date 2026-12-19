import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('javascript'), new URL('../fixtures/javascript/', import.meta.url));
testCaretFiles(plugin.getParser('javascriptreact'), new URL('../fixtures/javascriptreact/', import.meta.url));
