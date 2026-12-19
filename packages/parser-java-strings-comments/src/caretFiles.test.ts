import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('java-strings-comments'), new URL('../fixtures/java/', import.meta.url));
