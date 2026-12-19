import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import type { InstantiateOptions, NapiModule } from '@emnapi/core';
import { instantiateNapiModuleSync } from '@emnapi/core';
import type { Context } from '@emnapi/runtime';
import { createContext } from '@emnapi/runtime';

/** The one function we use from Sätteri's bindings. */
interface Binding {
  parseMdastWire(source: string, parseOptions: number, mdx: boolean, trackPositions: boolean): Uint8Array;
}

/**
 * The size Sätteri's build asks for, in 64 KiB pages.
 *
 * It's reserved, and only used as needed.
 */
const MEMORY_PAGES = { initial: 4000, maximum: 65536 };

const wasm = new WebAssembly.Module(readFileSync(wasmFile()));
/** Created on import, so a problem with the wasm file shows there, and not as a file that can't be parsed. */
let binding: Binding | undefined = instantiate();

/**
 * Parses Markdown into Sätteri's binary tree.
 *
 * Discards the wasm instance when it throws, since it can't be used after that. The next call starts a new one.
 */
export function parseMdastWire(source: string, parseOptions: number): Uint8Array {
  try {
    binding ??= instantiate();
    return binding.parseMdastWire(source, parseOptions, false, true);
  } catch (e) {
    binding = undefined;
    throw e;
  }
}

function instantiate(): Binding {
  const memory = new WebAssembly.Memory({ ...MEMORY_PAGES, shared: true });
  const { napiModule } = instantiateNapiModuleSync(wasm, {
    context: createCollectableContext(),
    asyncWorkPoolSize: 0,
    wasi: createWasi(memory),
    onCreateWorker() {
      throw new Error('Sätteri tried to start a thread');
    },
    overwriteImports: (imports) => ({
      ...imports,
      env: { ...imports.env, ...imports.napi, ...imports.emnapi, memory },
    }),
    beforeInit(source) {
      for (const [name, register] of Object.entries(source.instance.exports)) {
        if (name.startsWith('__napi_register__')) (register as () => void)();
      }
    },
  });
  return (napiModule as NapiModule).exports as Binding;
}

/**
 * Creates the context that holds everything of one wasm instance.
 *
 * A context cleans up when the process exits, which we don't need.
 * The listener for that would keep a discarded instance in memory, so it's removed.
 */
function createCollectableContext(): Context {
  const before = new Set(process.listeners('beforeExit'));
  const context = createContext();
  for (const listener of process.listeners('beforeExit')) {
    if (!before.has(listener)) process.removeListener('beforeExit', listener);
  }
  return context;
}

/**
 * Finds the wasm file.
 *
 * The build copies it next to the bundle. From source, it's in `node_modules`.
 */
function wasmFile(): URL | string {
  const bundled = new URL('./satteri.wasm', import.meta.url);
  if (existsSync(bundled)) return bundled;
  return createRequire(import.meta.url).resolve('@bruits/satteri-wasm32-wasi/satteri_napi.wasm32-wasi.wasm');
}

/**
 * Implements the few WASI calls Sätteri imports.
 *
 * `node:wasi` would do, but prints an `ExperimentalWarning`, and gives access to files we don't need.
 */
function createWasi(memory: WebAssembly.Memory): NonNullable<InstantiateOptions['wasi']> {
  const SUCCESS = 0;
  const wasiImport = {
    random_get(ptr: number, length: number) {
      new Uint8Array(memory.buffer, ptr, length).set(randomBytes(length));
      return SUCCESS;
    },
    environ_sizes_get(countPtr: number, sizePtr: number) {
      view().setUint32(countPtr, 0, true);
      view().setUint32(sizePtr, 0, true);
      return SUCCESS;
    },
    environ_get: () => SUCCESS,
    clock_time_get(_clock: number, _precision: bigint, timePtr: number) {
      view().setBigUint64(timePtr, BigInt(Date.now()) * 1_000_000n, true);
      return SUCCESS;
    },
    // Only a panic message is ever written. It's dropped, and reported as written.
    fd_write(_fd: number, iovsPtr: number, iovsLength: number, writtenPtr: number) {
      let written = 0;
      for (let i = 0; i < iovsLength; i++) written += view().getUint32(iovsPtr + i * 8 + 4, true);
      view().setUint32(writtenPtr, written, true);
      return SUCCESS;
    },
    sched_yield: () => SUCCESS, // cspell:ignore sched
    proc_exit(code: number) {
      throw new Error(`Sätteri exited with code ${code}`);
    },
  };
  return {
    wasiImport,
    initialize: (instance: WebAssembly.Instance) => (instance.exports._initialize as () => void)(),
    start: () => SUCCESS,
  } as NonNullable<InstantiateOptions['wasi']>;

  /** Made for each call, since the buffer is replaced when the memory grows. */
  function view(): DataView {
    return new DataView(memory.buffer);
  }
}
