import type { SelectedCSpellSettings } from '@internal/utils';

import { plugin } from './plugin.ts';

export type { SelectedCSpellSettings };

/** Registers the plugin, without choosing it for any file type. */
const settings: SelectedCSpellSettings = {
  plugins: [plugin],
};

export default settings;
