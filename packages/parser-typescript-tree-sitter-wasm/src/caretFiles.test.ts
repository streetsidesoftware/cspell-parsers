import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('javascript'), new URL('../fixtures/javascript/', import.meta.url));
testCaretFiles(plugin.getParser('typescript'), new URL('../fixtures/typescript/', import.meta.url));
testCaretFiles(plugin.getParser('typescriptreact'), new URL('../fixtures/typescriptreact/', import.meta.url));
