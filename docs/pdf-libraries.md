# PDF libraries on npm

Compared on 2026-12-09 for a static, browser-only site: files never leave the device, every
heavy part runs in a Web Worker, strict CSP (`'wasm-unsafe-eval'` allowed, D4), bundle budgets.
Versions, licences and dates from `npm view`; bundle numbers measured on our build.

## What we use

| Package           | Role                       | Licence    | Where                 | Cost (gzip)                                |
| ----------------- | -------------------------- | ---------- | --------------------- | ------------------------------------------ |
| `@cantoo/pdf-lib` | read, edit, write, encrypt | MIT        | PDF worker            | ~204 KB worker total (budget 260)          |
| `pdfjs-dist`      | render pages, thumbnails   | Apache-2.0 | render worker         | ~500 KB with its own worker (budget 550)   |
| `tesseract.js`    | OCR                        | Apache-2.0 | lazy client + `/ocr/` | 7 KB client; ~1 MB engine + ~3 MB/language |

### Inside the PDF worker (measured with a source map, 573 KB raw)

| Part                                                                  | Raw    | Share | Needed?                                                         |
| --------------------------------------------------------------------- | ------ | ----- | --------------------------------------------------------------- |
| `@cantoo/pdf-lib` itself                                              | 325 KB | 57%   | yes                                                             |
| unmapped (mostly pdf-lib's embedded data, e.g. standard font metrics) | 110 KB | 19%   | mostly yes                                                      |
| `html-entities`                                                       | 50 KB  | 9%    | only its `encode` (XML escaping for XMP metadata and form text) |
| `culori` (colour parsing)                                             | 41 KB  | 7%    | only `converter`, for colours given as CSS strings              |
| our code                                                              | 26 KB  | 5%    | yes                                                             |
| `node-html-better-parser`                                             | 11 KB  | 2%    | no: HTML/SVG drawing only                                       |
| `fflate` (compression)                                                | 9 KB   | 2%    | yes                                                             |

About **100 KB raw (18%)** comes from three packages the fork imports at the top of
`PDFDocument.js`, `colors.js`, `form/PDFForm.js` and `pdfa/xmp.js`, so tree-shaking can't drop
them. We use only a sliver of each. Options, cheapest first:

1. **Replace them with small shims** in the worker build (Vite `resolve.alias`): `encode` as a
   five-character XML escape (what `html-entities` does in its default mode), `converter` limited
   to hex/rgb strings or throwing for anything else, and a parser stub that throws (SVG/HTML
   drawing, which we never call). Estimated saving 25–30 KB gzip. Risk: the shims must match the
   real behaviour on our paths; unit tests for metadata, forms and colours plus the E2E suite
   cover them. **Done (L2, 2026-12-09):** shims in `src/lib/pdf/shims/`, aliased in
   `astro.config.mjs`, also left out of `licenses.txt`. The worker went from 248.7 KB to
   204.4 KB gzip (−44.3 KB, more than estimated).
2. Upstream a change making SVG support a separate entry point. Better long term, slower.
3. Use the original `pdf-lib`: smaller, but unmaintained since 2021 and no decryption (D2).

## Alternatives

| Package                                          | Version | Licence    | Last publish | Fits us?                                                                                                                                                               |
| ------------------------------------------------ | ------- | ---------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pdf-lib`                                        | 1.17.1  | MIT        | 2022-05      | Replaced by the fork (D2): no decryption, no fixes since 2021.                                                                                                         |
| `@libpdf/core` (Documenso)                       | 0.5.4   | MIT        | 2026-12      | New TypeScript library: parse, generate, encrypt, **sign (PAdES, WebCrypto)**. Deps: pako, pkijs, asn1js, noble hashes/ciphers. 0.x: watch, spike before signing work. |
| `pdfjs-dist`                                     | 6.5     | Apache-2.0 | 2026-11      | In use. Best renderer and parser in JS. Read-only (no saving edits apart from forms/annotations).                                                                      |
| `unpdf` (unjs)                                   | 3.0.0   | MIT        | 2026-12      | Wrapper over a serverless pdf.js build for text extraction. We already run pdf.js ourselves; no gain.                                                                  |
| `mupdf`                                          | 1.28    | AGPL-3.0   | 2026-11      | Excellent (render, edit, redact, repair) but AGPL would force the whole site under AGPL. Rejected.                                                                     |
| `@embedpdf/pdfium`                               | 2.15    | MIT        | 2026-09      | PDFium in WASM: render, text, forms, **redaction**, flatten. ~2 MB+ gzip. Candidate only for redaction or repair, lazy-loaded.                                         |
| `@neslinesli93/qpdf-wasm`                        | 0.3.1   | ISC        | 2026-11      | qpdf in WASM (443 KB): repair, linearize, object streams, structural check (`--check`). Good as a **test tool** (validate our output) and maybe "repair".              |
| `jspdf`, `pdfkit`, `pdfmake`, `@pdfme/generator` | —       | MIT        | 2026         | Create PDFs from scratch (text, tables). Not for editing existing files. Only useful for "text/Markdown → PDF".                                                        |
| `pdf-parse`                                      | 2.4     | Apache-2.0 | 2025-10      | Node text extraction on top of pdf.js. No gain.                                                                                                                        |
| `@signpdf/*`                                     | 4.1     | MIT        | 2026-11      | Cryptographic signing with a pdf-lib placeholder; built around Node crypto/node-forge. Browser use unproven; `@libpdf/core` looks cleaner for that.                    |
| `muhammara`                                      | 6.0     | Apache-2.0 | 2026-10      | Native Node addon (C++). Can't run in a browser.                                                                                                                       |
| `tesseract.js`                                   | 7.0     | Apache-2.0 | 2025-12      | In use.                                                                                                                                                                |
| `scribe.js-ocr`                                  | 0.19    | AGPL-3.0   | 2026-12      | Better OCR layout on top of Tesseract, but AGPL. Rejected.                                                                                                             |
| `mammoth`                                        | 1.13    | BSD-2      | 2026-12      | DOCX → simple HTML. Loses layout (see Word → PDF in `research.md`).                                                                                                    |

## Using dependencies directly

- `@cantoo/pdf-lib` → `fflate`: already direct-ish; nothing to gain.
- `pdfjs-dist`: we already import only the core and run our own worker; the image decoders and
  fonts load on demand from `/pdfjs/`.
- `tesseract.js` → `tesseract.js-core`: possible, but the 7 KB client handles worker setup,
  language loading and caching; replacing it saves little and adds risk.

## Conclusions

- Keep the current three. No licence or maintenance problem.
- L2 done: the SVG packages are shimmed, the worker is 44 KB gzip smaller.
- Consider `qpdf-wasm` as a dev-only validator in tests (R5 test corpus).
- Spike `@libpdf/core` only if we decide on cryptographic signing (D14).
