import type { IPlugin } from '@internal/utils';
import { createPlugin } from '@internal/utils';

import { parsers } from './parsers.ts';

export const plugin: IPlugin = createPlugin({ name: 'markdown', parsers });

export const supportedFileTypes: readonly string[] = plugin.supportedFileTypes;
