// @ts-check
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { licenses, SHIMMED } from './scripts/licenses.mjs';
import { serviceWorker } from './scripts/service-worker.mjs';

export default defineConfig({
  site: 'https://pdf.jakub.page',
  output: 'static',
  integrations: [
    serviceWorker(),
    licenses(),
    // Unlisted pages (noindex) stay out of the sitemap.
    sitemap({ filter: (page) => !/\/(404|research)\/?$/.test(new URL(page).pathname) }),
  ],
  build: {
    // Keep CSS/JS as external files so a strict CSP (no 'unsafe-inline') works.
    inlineStylesheets: 'never',
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      // pdf-lib's SVG, XFA and XMP helpers pull in about a fifth of the PDF worker; small shims
      // cover what we use (docs/pdf-libraries.md § Shims). Only bare imports match, so the shim
      // tests can still load the real packages.
      alias: SHIMMED.map((name) => ({
        find: new RegExp(`^${name}$`),
        replacement: fileURLToPath(new URL(`./src/lib/pdf/shims/${name}.ts`, import.meta.url)),
      })),
    },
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
