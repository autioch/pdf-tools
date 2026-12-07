# Backlog

Ideas and planned work, roughly in priority order within each section. Move an item to a PR
when work starts; delete it when merged.

## Features

- **Drag & drop reordering** of files in the merge list (keep the up/down buttons for keyboard
  and screen-reader users).
- **First-page thumbnail** for each file in the list. Needs a renderer (pdf-lib can't render) —
  evaluate pdf.js vs. alternatives; render in a worker/OffscreenCanvas; respect the CSP.
- **Reduce file size** (compression/optimisation): recompress images, strip unused objects and
  metadata. Research what's achievable fully client-side (e.g. WASM builds of qpdf/Ghostscript
  vs. JS-only approaches), plus licensing (Ghostscript is AGPL).
- **PWA / offline:** installable app with a service worker precaching all assets
  (e.g. `@vite-pwa/astro`), manifest, icons. Check the CSP (`worker-src`, `manifest-src`).

## Research

- **PDF library choice.** `pdf-lib` is unmaintained since 2022. Compare options: the maintained
  fork `@cantoo/pdf-lib`, WASM builds of qpdf / MuPDF / PDFium, other JS libraries. Criteria:
  maintenance, bundle size, dependencies, licence, encrypted PDF support, rendering ability.
  Fallback: write our own minimal implementation for the operations we need (merging is mostly
  object renumbering + page tree assembly) — many libraries are thin layers over smaller packages
  anyway. Keep `src/lib/pdf` as the only adapter so the swap stays local.

## Later (when there is more than one tool)

- Separate page per tool (`/merge`, …) with the home page listing tools.
