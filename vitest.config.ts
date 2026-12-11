/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // The merge memory test forces garbage collection to measure what is really held. V8 frees
    // ArrayBuffer memory on a background thread after gc() unless told not to, so on a slow CI
    // runner the count could still include buffers that were already garbage.
    execArgv: ['--expose-gc', '--no-concurrent-array-buffer-sweeping'],
  },
});
