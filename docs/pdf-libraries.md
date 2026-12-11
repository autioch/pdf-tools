# PDF libraries

What the site uses and why the alternatives don't fit a static, browser-only site with a strict
CSP and bundle budgets.

## In use

| Package           | Role                       | Licence    | Where                 |
| ----------------- | -------------------------- | ---------- | --------------------- |
| `@cantoo/pdf-lib` | read, edit, write, encrypt | MIT        | PDF worker            |
| `pdfjs-dist`      | render pages, read text    | Apache-2.0 | render worker         |
| `tesseract.js`    | OCR                        | Apache-2.0 | lazy client + `/ocr/` |

Calling `tesseract.js-core` directly would save little: the 7 KB client handles the worker,
language loading and caching.

## Shims

`@cantoo/pdf-lib` imports three packages at the top of its modules, so tree-shaking can't drop
them, yet we use a sliver of each. `src/lib/pdf/shims/` replaces them in the worker build
(aliased in `astro.config.mjs`), which saves about 44 KB gzip:

- `html-entities`: only `encode` (XML escaping for XMP metadata and form text).
- `culori`: only `converter`, for colours given as hex or rgb strings.
- `node-html-better-parser`: HTML and SVG drawing, which we never call; the stub throws.

`shims.test.ts` compares each shim with the real package on our paths.

## Not used

| Package                                          | Why not                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `pdf-lib`                                        | No decryption, no fixes since 2021 (D2).                                                                      |
| `mupdf`, `scribe.js-ocr`                         | AGPL-3.0 would put the whole site under AGPL.                                                                 |
| `@embedpdf/pdfium`                               | About 2 MB gzip. Candidate only for redaction or repair (F32), lazy-loaded.                                   |
| `@libpdf/core`                                   | Signs with WebCrypto (PAdES); 0.x. The candidate if signing is ever built (D14).                              |
| `@neslinesli93/qpdf-wasm`                        | 443 KB. Dev only, as the independent validator in tests; the engine for linearizing if F39 is built.          |
| `unpdf`, `pdf-parse`                             | Wrappers over pdf.js, which we run ourselves.                                                                 |
| `jspdf`, `pdfkit`, `pdfmake`, `@pdfme/generator` | Create PDFs from scratch; can't edit existing files.                                                          |
| `@signpdf/*`                                     | Built around Node crypto; `@libpdf/core` fits the browser better.                                             |
| `muhammara`                                      | Native Node addon; can't run in a browser.                                                                    |
| `mammoth`                                        | DOCX to simple HTML, losing the layout (D13).                                                                 |
