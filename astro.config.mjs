// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { licenses } from './scripts/licenses.mjs';
import { serviceWorker } from './scripts/service-worker.mjs';

export default defineConfig({
  site: 'https://pdf.jakub.page',
  output: 'static',
  integrations: [serviceWorker(), licenses()],
  build: {
    // Keep CSS/JS as external files so a strict CSP (no 'unsafe-inline') works.
    inlineStylesheets: 'never',
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      assetsInlineLimit: 0,
      rollupOptions: {
        output: {
          // A name the bundle budget can find: the OCR client loads only when OCR is used.
          manualChunks: (id) => (id.includes('/node_modules/tesseract.js/') ? 'tesseract' : null),
        },
      },
    },
    worker: { format: 'es' },
  },
});
