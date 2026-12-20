import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { mergeConfig } from 'tsdown';

import base from '../../.config/tsdown.config.ts';

const wasmFile = createRequire(import.meta.url).resolve('@bruits/satteri-wasm32-wasi/satteri_napi.wasm32-wasi.wasm');

/** Every name that Sätteri's JavaScript imports from its bindings, none of which is used. */
const noBinding = readFileSync(
  createRequire(import.meta.url)
    .resolve('satteri')
    .replace('index.js', 'binding.js'),
  'utf8',
).replace(/export \{([^}]*)\} from .*/, (_, names: string) =>
  names.replace(/\w+/g, 'export const $& = undefined;').replaceAll(',', '\n'),
);

export default mergeConfig(base, {
  entry: ['src/index.ts', 'src/plugin.ts'],
  // `src/satteri/binding.ts` loads it from here.
  copy: [{ from: wasmFile, to: 'dist', rename: 'satteri.wasm' }],
  deps: {
    onlyBundle: ['@cspell/cspell-types', '@emnapi/core', '@emnapi/runtime', '@emnapi/wasi-threads', 'satteri', 'tslib'],
  },
  plugins: [
    {
      name: 'leave-out-native-sätteri',
      // Sätteri loads its native or wasm package here. We load the wasm file ourselves.
      resolveId: (id: string) => (id === '#binding' ? { id: '\0no-binding', moduleSideEffects: false } : undefined),
      load: (id: string) => (id === '\0no-binding' ? { code: noBinding, moduleSideEffects: false } : undefined),
    },
  ],
});
