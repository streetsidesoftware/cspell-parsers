import { mergeConfig } from 'tsdown';

import base from '../../.config/tsdown.config.ts';

export default mergeConfig(base, {
  entry: ['src/index.ts'],
  // No dependencies to bundle, so nothing may be inlined.
  deps: { onlyBundle: [] },
});
