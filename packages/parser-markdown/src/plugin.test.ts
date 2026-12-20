import type { AdvancedCSpellSettings } from '@cspell/cspell-types';
import { expect, it } from 'vitest';

import settings from './index.ts';
import { parsers } from './parsers.ts';
import { plugin, supportedFileTypes } from './plugin.ts';

it('has one parser, for Markdown', () => {
  expect(plugin.parsers).toEqual(parsers);
  expect(supportedFileTypes).toEqual(['markdown']);
});

it('is registered by the main entry', () => {
  const cspellSettings: AdvancedCSpellSettings = settings;
  expect(cspellSettings.plugins).toEqual([plugin]);
});
