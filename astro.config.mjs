// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { serviceWorker } from './scripts/service-worker.mjs';

export default defineConfig({
  site: 'https://pdf.jakub.page',
  output: 'static',
  integrations: [serviceWorker()],
  build: {
    // Keep CSS/JS as external files so a strict CSP (no 'unsafe-inline') works.
    inlineStylesheets: 'never',
  },
  vite: {
    plugins: [tailwindcss()],
    build: { assetsInlineLimit: 0 },
    worker: { format: 'es' },
  },
});
