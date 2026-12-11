/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // The merge memory test forces garbage collection to measure what is really held.
    execArgv: ['--expose-gc'],
  },
});
