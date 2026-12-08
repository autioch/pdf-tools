# Backlog

Planned work, specified well enough to be picked up and finished without further questions.
Visitor-facing text in any item follows the `english-copy` skill.

## How to use this file

- **Status**: `Ready` (spec complete, can start), `Decision` (waits for an answer in
  [Decisions](#decisions-needed); the recommended default is noted), `Later` (deliberately parked).
- **Priority**: **P1** needed for a site people can trust, **P2** makes it complete and polished,
  **P3** nice to have.
- **Order**: follow [Execution order](#execution-order). An item may start only when everything
  in its `Depends` line is merged.
- **Definition of done** (every item): unit tests for pure code, an E2E test for each new user
  flow, `npm run verify` and E2E green, bundle budgets kept (or raised as the item says, with the
  reason in the PR), the deploy preview checked with a script (flow works, no console errors
  apart from Netlify's preview toolbar, no requests leaving the origin), production checked after
  merge. Delete the item from this file in the same PR; add new findings as new items.
- When an item turns out bigger than written, split it here first, then continue.

## Decisions

Answered on 2026-12-08: **D1–D6, D8 and D9 accepted as recommended**; D7 later. Also decided:
everything stays in the single-page app for now (add files, set options, get the result file);
separate content pages wait until the features are complete and the UI/UX cleanup starts.

- **D1 Autonomous loop** (accepted). Treat `Ready` items as approved plans: implement, open the PR, get CI
  green, verify the preview, merge, verify production, report briefly in chat, take the next
  item. Stop and ask only for `Decision` items or a real blocker. Needs a matching change to the
  Workflow section of `CLAUDE.md`. _Recommended: yes._
- **D2 Switch to `@cantoo/pdf-lib`** (maintained fork; adds decrypting with a known password) and
  raise the PDF worker budget from 200 KB to 260 KB gzip. _Recommended: yes._ See L1.
- **D3 pdf.js as the page renderer**, in its own lazy worker with its own budget (≤ 550 KB gzip;
  measured 514 KB), loaded when the first file is added. Thumbnails on by default.
  _Recommended: yes._ See F3.
- **D4 Allow WebAssembly in the CSP** (`'wasm-unsafe-eval'` in `script-src`). It permits compiling
  WebAssembly only, not JS `eval`. Needed for OCR (tesseract) and qpdf; pdf.js works without it
  (slower JS fallbacks, approximate ICC colours). _Recommended: yes, added in the OCR PR only._
- **D5 OCR download cost**: about 1 MB engine + 3 MB per language, fetched on first use and
  cached. Languages at launch: English and Polish. _Recommended: yes._ See F11.
- **D6 Content pages as separate routes** (accepted, but parked with the single-page decision) (`/privacy`, `/about`, `/faq`, `/tips`, `/pdf-facts`,
  `/licenses`). The tools stay on the home page. _Recommended: yes._
- **D7 Name, logo and redesign brief.** Needed before T1 and X1. Until then keep "PDF Tools".
  _No default: needs your input._
- **D8 Size limits**: warn when the files together exceed 300 MB; refuse a single file over 1 GB
  (browsers can't reliably hold more in one buffer). _Recommended: these numbers._ See S3.
- **D9 Links in merged files**: plain web links (`/URI`) are kept; scripts, launch actions, form
  submission, attachments and page open/close actions are removed. _Recommended: yes._ See S1.

## Research results

Measured on 2026-12-08 (gzip -9 sizes). The spike code lived in the session scratchpad; the
numbers and conclusions below are what matters.

- **Active content survives merging today.** A page with `/AA` JavaScript, a `/Launch` link, a
  `/SubmitForm` button and a `/FileAttachment` annotation keeps all of them after `mergePdfs`;
  `/URI` links too. Only the catalog `/OpenAction` is dropped (the catalog isn't copied). → S1.
- **pdf-lib** 1.17.1 (May 2022, unmaintained): 179 KB bundled. **`@cantoo/pdf-lib`** 2.11.1
  (Sept 2026, MIT): drop-in replacement. With the import swapped, types check and all 74 unit
  tests pass unchanged; our worker grows from 175 KB to 243 KB. Supports
  `PDFDocument.load(bytes, { password })` and `encrypt()`. Pure JS, so no CSP change.
- **pdf.js** 6.5 (Apache-2.0): `pdf.min.mjs` 136 KB + `pdf.worker.min.mjs` 378 KB. Rendering
  inside our own module worker with `OffscreenCanvas` works **under the current strict CSP**:
  - Import `pdf.min.mjs` in the worker and set `GlobalWorkerOptions.workerSrc` to the pdf.js
    worker. pdf.js falls back to a "fake worker" in the same thread, which is fine because it is
    already off the main thread. Don't import `pdf.worker.min.mjs` directly: it takes over
    `onmessage`.
  - Options that worked: `isEvalSupported: false`, `enableScripting: false`,
    `disableFontFace: true` (without it, embedded fonts render as boxes in a worker; it also keeps
    font parsing away from the OS font stack), `useWorkerFetch: true` plus absolute
    `standardFontDataUrl` and `wasmUrl` (relative URLs fail to load the standard fonts).
  - Without `'wasm-unsafe-eval'`, pdf.js logs a warning for ICC colour spaces and uses JS
    fallbacks: `openjpeg_nowasm_fallback.js` 89 KB, `jbig2_nowasm_fallback.js` 42 KB, loaded only
    for such images.
  - Assets to self-host: `standard_fonts/` (820 KB raw, fetched per font when needed) and
    `wasm/`. `cmaps/` is needed only for non-embedded CJK fonts.
  - Speed: a one-page A4 thumbnail at scale 0.3 takes about 80–110 ms including document load.
- **qpdf WASM** (`@neslinesli93/qpdf-wasm`, ISC, Nov 2026): 443 KB. In Node: initialises in
  about 20 ms; encrypts and decrypts (wrong password → exit code 2, "invalid password");
  `--object-streams=generate --recompress-flate` shrank an unoptimised 50-page file by 49%. It
  needs D4. With `@cantoo/pdf-lib` covering decryption it is optional (F8 step 4).
- **MuPDF** WASM is AGPL-3.0 → rejected (licence). **PDFium** WASM (`@embedpdf/pdfium`) is
  2.1 MB → rejected (size).
- **tesseract.js** 7 (Apache-2.0): core `tesseract-core-simd-lstm.wasm` 1.06 MB. English
  `best_int` data 2.95 MB (`@tesseract.js-data/eng`, MIT). By default it loads from a CDN and
  spawns its worker from a blob; we must set `workerPath`, `corePath` and `langPath` to
  self-hosted files and `workerBlobURL: false`. Needs D4.
- **ZIP**: `fflate` zipSync 4.6 KB, `client-zip` 3.2 KB. PDFs are already compressed, so a
  store-only ZIP is enough. Writing our own (CRC-32 + local headers + central directory, about
  100 lines) avoids a dependency. → F6.
- **Drag and drop**: native HTML5 DnD doesn't work with touch. SortableJS is 13 KB+; a small
  Pointer Events implementation in `@lib/dom` fits the budget. → F1.
- **PWA**: `@vite-pwa/astro` pulls in Workbox. A hand-written service worker (precache the build
  manifest, runtime-cache lazy assets) is about 80 lines. → F12.
- **Headers in production** already include `Strict-Transport-Security: max-age=31536000`
  (Netlify default) and `Cross-Origin-Opener-Policy: same-origin`. → S5.
- **Dev tools**: `@axe-core/playwright` (MPL-2.0, dev only) is fine.

## Execution order

Features first, except where something is broken or another item depends on it.

1. **Make the current tool safe**: S1 → S2 → S3. S1 is a live issue.
2. **Cheap guardrails**: Q1, S7.
3. **Library foundation**: L1 (D2) → F7.
4. **Merge list UX**: F1, F2.
5. **Seeing pages**: F3 (D3) → F4 → F5, F13.
6. **More outputs**: F6, F14.
7. **Smaller files**: F8 → F9.
8. **Keep structure**: F10.
9. **Offline and OCR**: F12 → F11 (D4, D5).
10. **Site basics that fit one page**: B3, S5, B5.
11. **Quality**: Q2, Q4, Q3, Q5.
12. **Later** (after the features, with the UI/UX cleanup): B1, C1–C8, B2, B4, S6; then T1,
    X1 (D7), B6, T2.

---

## Security

### S1 Strip active content from the output · P1 · Ready (default D9)

- **Why**: proven above. A merged file can carry scripts and launch actions the user never saw.
- **How**:
  - Add `src/lib/pdf/sanitize.ts` with `sanitizePages(doc)`, run on the output document in
    `mergePdfs` before saving. For each page:
    - delete `/AA`;
    - for each annotation in `/Annots`:
      - drop `Subtype` `FileAttachment`, `Sound`, `Movie`, `Screen`, `RichMedia` and `3D`;
      - on the rest, delete `/AA`;
      - if `/A` has `S` other than `URI` or `GoTo`, delete `/A`; this covers `JavaScript`,
        `Launch`, `SubmitForm`, `ImportData`, `GoToR`, `GoToE` and `Rendition`;
      - follow `/Next` chains in actions the same way.
  - Don't copy the source catalog's `/Names`, `/OpenAction` or `/AcroForm` `/XFA`. That's
    already true today; add a test so it stays true.
  - Return a summary: `{ removed: { scripts, launches, submits, attachments, other } }`, and
    extend the merge output to `{ bytes, report }`.
- **Files**: `src/lib/pdf/sanitize.ts` (+ test), `merge.ts`, `index.ts`,
  `src/lib/pdf-worker/protocol.ts`, `worker.ts`, `src/features/merge/controller.ts`.
- **Tests**: hostile fixtures built in code in `src/lib/pdf/test-utils.ts` (page `/AA`
  JavaScript, `Launch` link, `URI` link, `SubmitForm` widget, `FileAttachment` annotation,
  catalog `OpenAction`). The output must contain no `/JavaScript`, `/Launch`, `/SubmitForm`,
  `/FileAttachment` or `/AA`, and must keep `/URI` links and the page content.
- **Done when**: the hostile-fixture test passes, and the E2E merge of a hostile file yields a
  clean output.

### S2 Tell the user what was removed · P1 · Ready · Depends S1

- **How**:
  - Today, detection only flags `javascript` and `attachments` at inspection time. Make
    `inspectPdf` count the same categories S1 removes, using the same predicate functions shared
    from `sanitize.ts`.
  - Card notices change to "Has scripts. They’ll be removed from the merged file." and "Has
    attached files. They won’t be in the merged file."
  - After merging, the status line adds the report when anything was removed: "Done!
    merged.pdf is in your downloads. Scripts and attachments were left out."
- **Files**: `src/lib/pdf/features.ts`, `src/features/merge/describe.ts` (+ tests), `view.ts`.
- **Done when**: unit tests cover the notices, and E2E checks the status text for a hostile file.

### S3 Resource limits and worker crashes · P1 · Ready (default D8)

- **How**:
  - In `features/merge/state.ts`, add `MAX_FILE_BYTES = 1 GiB` and `WARN_TOTAL_BYTES = 300 MB`.
    - A file over the limit gets status `error`: "“x.pdf” is too big to handle in a browser (over
      1 GB)." It is never read.
    - Over the total, the status line says "That’s a lot of data. Your browser may slow down or
      run out of memory."
  - In the worker, catch `RangeError` and other allocation errors and map them to
    `PdfError('too-large', …)`.
  - In the client, an `error` event already rejects pending calls; also handle `messageerror`.
    Add a fake `Worker` test double to check that the controller shows "Your browser ran out of
    memory while merging. Try fewer or smaller files." and that the next run spawns a fresh
    worker.
  - Guard against deep nesting: `walkDicts` gets a depth limit of 64 and a visited set; a
    stack-overflow `RangeError` maps to `invalid`.
- **Tests**: unit tests for the limits and the error mapping; a fixture with 10 000 nested arrays
  must fail with `invalid`, not crash; E2E for the oversized-file message, using a fake `File`
  with a large `size` (`Object.defineProperty`, so nothing is allocated).

### S5 Headers review · P2 · Ready

- Add `Cross-Origin-Resource-Policy: same-origin` and `Cross-Origin-Embedder-Policy:
require-corp`. Check that COEP doesn't break the workers or the downloads; drop it if it does.
- Set HSTS explicitly to `max-age=63072000; includeSubDomains`. Add `preload` only after asking,
  since it affects all of `jakub.page`.
- Check with securityheaders.com and Mozilla Observatory (manual, from the browser; note the
  results in the PR).
- **Done when**: E2E still passes with the headers parsed from `netlify.toml`.

### S6 `/.well-known/security.txt` · P2 · Later · Depends B1

- `public/.well-known/security.txt` with `Contact:` pointing at the GitHub security advisories
  page of the repo (no email; contact stays on GitHub), `Expires:` one year ahead,
  `Preferred-Languages: en, pl`, `Canonical:`. Add a backlog item to renew `Expires`.

### S7 Supply chain · P2 · Ready

- `.github/dependabot.yml`: npm weekly (grouped minor/patch) and github-actions weekly.
- Pin Actions to commit SHAs with a version comment.
- Add `npm audit --omit=dev --audit-level=high` to the `verify` job; dev-only advisories don't
  block.
- Dependabot PRs follow the small-change rule: merge when green.

## Library

### L1 Switch to `@cantoo/pdf-lib` · P2 · Ready

- **How**: `npm i @cantoo/pdf-lib && npm rm pdf-lib`; replace the specifier in `src/lib/pdf/**`,
  `e2e/**` and `eslint.config.js` (the `pdfLib` rule). Raise the worker budget to 260 KB in
  `scripts/check-bundle-size.mjs`.
  - Check for tree-shaking wins: import the specific classes we use from the package's `es/`
    entry if that drops `culori` and `node-html-better-parser` (SVG drawing, unused).
  - Update the mentions of pdf-lib in `CLAUDE.md`.
- **Done when**: all tests pass and the worker is ≤ 260 KB (record the size in the PR).

## Features

### F1 Drag and drop to reorder files · P1 · Ready

- **How**:
  - Add `src/lib/dom/sortable.ts`: `bindSortable(list, { handle, onMove(id, toIndex) })` on
    Pointer Events.
    - `pointerdown` on a handle, then `setPointerCapture`.
    - Move after 4 px; long-press of 250 ms on touch so scrolling still works.
    - The dragged row gets `data-dragging`; a placeholder keeps the gap.
    - Auto-scroll near the viewport edges; `Escape` cancels.
  - Add a visible drag handle (grip icon) per card with `aria-label` "Drag to reorder: x.pdf".
    The up/down buttons stay for keyboard and screen-reader users.
  - Add the state transition `moveItemTo(state, id, index)` with tests; announce the result
    through the status line ("Moved x.pdf to position 2.").
- **Tests**: unit tests for `moveItemTo`; E2E with `page.mouse` (desktop) and touch emulation
  (`hasTouch: true`, dispatching pointer events with `pointerType: 'touch'`).
- **Done when**: reordering works with mouse and touch at 320 px width, and focus is kept.

### F2 Progress and cancel · P2 · Ready

- **How**:
  - The worker protocol gets progress messages
    (`{ id, progress: { done, total, stage } }`) sent per source in merge.
  - `run()` gets `options.onProgress` and returns `{ promise, cancel }`. `cancel` terminates the
    worker, rejects with `AbortError` and spawns a fresh worker next time.
  - The view shows a `<progress>` bar under the status line while merging ("Merging file 2 of
    5…") and a "Cancel" button. Canceled → "Merging stopped. Nothing was saved."
- **Tests**: unit tests for the client with a fake `Worker`; E2E cancels a merge of large
  generated files.

### F3 Page renderer and first-page thumbnails · P2 · Ready

- **How**:
  - Add a new module `src/lib/pdf-render/`, the only place that imports `pdfjs-dist` (add an
    ESLint rule like `pdfLib`). It is a worker built from the spike recipe in
    [Research results](#research-results), with a client mirroring `lib/pdf-worker`.
    - API: `renderPage({ bytes, page, width }) → ImageBitmap` (transferable), and
      `renderPages(…)` for several pages from one loaded document, which stays cached per
      file id until `release(id)`.
  - Copy `standard_fonts/` and `wasm/` from `pdfjs-dist` to `public/pdfjs/` at build time with a
    small script run from `prebuild`. Don't commit them.
  - The card shows a 64 px wide first-page thumbnail at the left. Render it with
    `<canvas>.getContext('bitmaprenderer')` (no image blobs needed; CSP-neutral). Show a
    placeholder while rendering and nothing on failure.
  - Budget: add a "renderer worker ≤ 550 KB" entry to `check-bundle-size.mjs`. pdf.js's own
    worker file counts toward it.
  - Rendering safety lives in `lib/pdf-render` options and is tested: scripting off, eval off,
    font face off, no network except our own `/pdfjs/`.
- **Tests**: unit-test the option object; E2E checks that the thumbnail canvas has non-white
  pixels and that no CSP errors appear.
- **Done when**: thumbnails show for all fixtures, the budget passes, and the main thread stays
  under 20 KB.

### F4 Visual page picker · P2 · Ready · Depends F3

- **How**: under the range field, a "Show pages" toggle opens a grid of page thumbnails. Each
  is a real checkbox (`aria-label` "Page 3 of x.pdf") styled as a tile with the page number.
  - Clicking a tile updates the range text through `formatPageRanges`, so both stay in sync;
    picking a page in "All pages" mode switches the mode to "Only these pages".
  - Grids over 50 pages render lazily with `IntersectionObserver`.
- **Tests**: E2E: toggle pages 2 and 3, and the field shows `2–3`; typing `1` updates the
  checkboxes.

### F5 Reorder pages within a file · P3 · Ready · Depends F4

- **How**: a "Keep the order I type" checkbox next to the range field. When on,
  `parsePageRanges` returns pages in typed order with duplicates allowed (new option
  `{ keepOrder: true }`). In the picker grid, tiles become draggable through `bindSortable`
  (F1).
- **Tests**: unit tests for the parser option; E2E: `3, 1` gives widths in that order.

### F6 Split a PDF · P2 · Ready

- **How**:
  - Add an output mode switch above the file name: "One merged PDF" (default) or "Separate
    files". In separate mode:
    - each file card's selection is cut into parts: "Every page", "Every N pages", or "By
      ranges" (`1–3; 4–6; 7`, where semicolons separate output files);
    - the result is a ZIP named after the output name, holding `<file>-p1-3.pdf` and so on.
  - Add `src/lib/files/zip.ts`, a store-only ZIP writer with a CRC-32 table and UTF-8 file names
    (flag bit 11).
  - The worker operation `split({ source, parts: number[][] }) → Uint8Array[]`.
- **Tests**: unit tests for the zip writer (round trip through a tiny reader written in the
  test) and for splitting parts; E2E downloads the ZIP and checks its entries and page counts.

### F7 Open password-protected files · P2 · Ready · Depends L1

- **How**:
  - An `encrypted` error card gets a password field and an "Unlock" button. The password goes
    to the worker, is used for `PDFDocument.load(bytes, { password })`, and is never stored or
    logged.
  - A wrong password shows "That password didn’t work." Unlocked files behave like normal files,
    and the merged output is unencrypted (say so in a notice: "The merged file won’t have a
    password.").
  - Scope rule: we open files whose password the user knows. No guessing, no cracking.
- **Tests**: fixture encrypted in code with `doc.encrypt()`; E2E unlocks it and merges.

### F8 Reduce file size · P2 · Ready

- **How**: add a "Make it smaller" option (checkbox, off by default) next to the output name, with
  a quality choice: "Good for screens" (JPEG q 0.7, max 150 dpi) or "Smallest" (q 0.5, max
  100 dpi). Steps, all in the PDF worker:
  1. **Dedupe identical streams** (fonts, logos, images repeated across merged files): hash the
     decoded stream bytes plus the dictionary and point all references at one copy. Always on,
     since it never loses quality.
  2. **Recompress JPEG images** (`DCTDecode`) bigger than 50 KB: `createImageBitmap(blob)` →
     `OffscreenCanvas` → `convertToBlob({ type: 'image/jpeg', quality })`, downscaled to the
     dpi limit using the image's drawn size on the page. Keep the original if the result isn't
     at least 10% smaller.
  3. **Recompress Flate RGB/Gray 8-bit images** with no alpha (`SMask`) the same way. Skip
     masks, indexed, CMYK, 1-bit and JBIG2.
  4. Optional, behind D4: qpdf `--object-streams=generate --recompress-flate`. Only if steps
     1–3 leave obvious gains (measure on real files first).
  - Show before and after sizes in the done message: "Done! merged.pdf is in your downloads
    (4.2 MB, down from 11.8 MB)."
- **Tests**: fixtures with a large JPEG (generated on a canvas in E2E; in unit tests a
  pre-encoded JPEG byte string in code) and duplicated fonts across two files. The output must
  be smaller and keep the page count and sizes.

### F9 Embedded font report and dedupe · P2 · Ready · Depends F8

- **Rescoped**: dropping embedded fonts breaks text in most files (subset CID fonts have no
  fallback), and proper subsetting needs a font engine (HarfBuzz WASM). Instead:
  - list fonts with their sizes in the card (a "Fonts" row under the size bar: "Inter (subset)
    120 KB, Arial 40 KB"), from `FontDescriptor` and `FontFile*`;
  - F8's dedupe already merges identical font files across inputs;
  - drop the embedded copy only for the 14 standard fonts (Helvetica, Times, Courier, Symbol,
    ZapfDingbats families) when it's a full, non-subset copy: viewers have them built in.
- **Tests**: a fixture embedding a standard font; it must be gone from the output, and the text
  must still be extractable.

### F10 Keep bookmarks and form fields when merging · P2 · Ready

- **How**:
  - **Bookmarks**: read each source's outline tree (`/Outlines` → `First`/`Next`, `Title`,
    `Dest` or `A` GoTo). Map destination page refs to the copied pages; drop entries pointing at
    pages that weren't selected. Build one output outline with a top-level entry per file (the
    file name) holding its bookmarks.
  - **Forms**: copy each source's `/AcroForm` `/Fields` for the selected pages. Rename
    conflicting fully-qualified names by prefixing `f<index>.` and merge them into one output
    AcroForm with `NeedAppearances true`. Drop XFA.
  - Update the notices: bookmarks and forms now carry over, so remove the "won’t carry over"
    texts.
- **Tests**: fixtures with outlines and with same-named fields in two files; the output has both
  fields fillable (field names via `getForm().getFields()`) and the outline titles.

### F11 OCR: make scans searchable · P2 · Ready · Depends F3, F12

- **How**:
  - Self-host the tesseract.js worker, core (simd-lstm and lstm builds) and `eng`/`pol`
    `best_int` data under `public/ocr/`, copied at build time like pdf.js.
  - A "Make scans searchable" option appears on cards flagged as scans (existing detection). For
    each page:
    - render it at 300 dpi with `lib/pdf-render`;
    - run tesseract with `textonly_pdf: '1'` to get a text-only PDF page;
    - overlay it on the original page with `embedPage` (invisible text, original image untouched;
      the ocrmypdf approach).
  - The language select defaults to Polish when the browser language is `pl`, otherwise English.
  - Progress per page (F2), cancelable.
  - A new `src/lib/ocr/` module is the only importer of tesseract.js.
- **Tests**: E2E draws text to an image, wraps it in a PDF in code, runs OCR, then checks that our
  own excerpt extraction reads the words.

### F12 Offline and installable (PWA) · P2 · Ready · Depends F3

- **How**:
  - Add `public/manifest.webmanifest` (name per D7, icons from B5, `display: standalone`) and a
    hand-written `src/sw.ts`, built to `/sw.js`.
    - Precache the HTML and the hashed `/_astro/*` files listed by a small Astro integration at
      `astro:build:done`.
    - Runtime cache-first for `/pdfjs/*` and `/ocr/*` on first use.
    - Network-first for HTML; delete old caches on `activate`.
  - Registration lives in a tiny module loaded after the page is idle.
  - Show "Works offline" in the footer only after the service worker reports ready.
  - CSP: `worker-src 'self'` already covers it; add `manifest-src 'self'`.
- **Tests**: E2E: load, go offline with `context.setOffline(true)`, reload, merge two files.

### F13 Rotate pages · P3 · Ready · Depends F4

- Per tile in the picker: rotate buttons with `aria-label` "Rotate page 3 of x.pdf". The state
  keeps `rotations: Record<page, 0 | 90 | 180 | 270>`, applied with `page.setRotation` after
  copying. Thumbnails reflect the rotation through a CSS transform set via CSSOM.

### F14 Images to PDF · P3 · Ready

- **How**:
  - Accept JPEG and PNG in the drop zone, detected by magic bytes in `lib/files`. Each image
    becomes a one-page PDF before merging, in the worker (`embedJpg`/`embedPng`), on an A4 page
    with 10 mm margins, or at "Image size".
  - HEIC/WebP: decode via `createImageBitmap` and re-encode as JPEG when the browser supports it;
    otherwise mark the file as an error ("This browser can’t read HEIC images. Convert them to
    JPEG first.").
- **Tests**: unit tests for detection; E2E merges a PNG and a PDF.

## Site basics

### B1 Navigation and footer links · P1 · Later

- Header: site name (home link) plus "About" and "Privacy". Footer: Privacy, About, FAQ, Tips,
  Licences, Source code. The active page gets `aria-current="page"`. On mobile the links wrap;
  no hamburger menu is needed for this many links.

### B2 404 page · P1 · Later · Depends B1

- `src/pages/404.astro` in the same layout: one short line ("There’s nothing at this address.")
  and a link to the home page. Netlify serves `404.html` automatically.

### B3 `<noscript>` message · P1 · Ready

- In `MergeTool.astro`, a `<noscript>` paragraph: "This tool needs JavaScript. It runs on your
  device, so turning it on doesn’t send your files anywhere." The drop zone starts `hidden` and
  the mount script shows it, so without JavaScript only the message is visible (no inline CSS
  needed).

### B4 SEO · P2 · Later · Depends B1

- `@astrojs/sitemap`, a canonical link, unique titles and descriptions per page, a
  `WebApplication` JSON-LD block (`<script type="application/ld+json">` is data, not executed,
  so the CSP allows it; verify there are no console errors).
- An Open Graph image (1200×630 PNG, rendered once from an SVG by a script and committed).

### B5 Icons and manifest · P2 · Ready

- `favicon.svg` exists. Add `apple-touch-icon.png` (180), `icon-192.png` and `icon-512.png`
  (maskable), rendered from the SVG by `scripts/icons.mjs` with Playwright (no new dependency)
  and committed. Link them from `BaseLayout`.

### B6 Polish version · P3 · Later · Depends D7, content pages

- `/pl/` routes with Astro i18n, strings moved to dictionaries, and a Polish copy skill (port
  `polish-copy` from the tinctures repo).

## Content pages (D6) · Later

All copy goes through the `english-copy` skill. Each page uses `BaseLayout`, has its own title
and description, and is linked from B1. Facts need sources linked inline.

- **C1 Privacy · P1** — what happens to files (read in the browser, processed in a worker, never
  sent; the CSP `connect-src 'self'` enforces it, with a link to `netlify.toml`); what Netlify
  logs (IP, user agent, URL, time; no file contents); no cookies, analytics or local storage
  (update when the PWA caches assets); a "Last updated" date.
- **C2 About · P1** — who makes it (link to the repo owner's GitHub profile), why (distrust of
  upload sites), how it works in plain words, what it doesn't do (no cloud, no accounts), MIT
  licence.
- **C3 Check it yourself · P1** (a section on Privacy) — DevTools Network tab steps for Chrome,
  Firefox and Safari; load the page, go offline, merge; the source code link.
- **C4 Tips · P2** — remove a password you know (F7 if done, else browser print-to-PDF, Preview
  on macOS), shrink a PDF (F8), scan to PDF on a phone (built-in scanner apps), merge on a phone.
  A note that we don't help with passwords you don't own.
- **C5 PDF facts · P2** — history (Adobe 1993, ISO 32000-1:2008, ISO 32000-2:2020), what's inside
  a PDF (objects, streams, cross-reference table), why PDFs can run scripts, PDF/A. Sources: ISO,
  Adobe, PDF Association.
- **C6 FAQ · P2** — Is it free? Are there limits (S3 numbers)? Password-protected files (F7)?
  Offline (F12)? Which browsers (Q2 results)? Why do bookmarks get lost (until F10)?
- **C7 Licences · P2** — generated at build from the `package.json` and licence files of runtime
  dependencies (pdf-lib or its fork, pdf.js, tesseract when used) by `scripts/licenses.mjs` into
  a data file the page renders. Plus the site's own MIT licence.
- **C8 Changelog · P3** — a hand-kept `CHANGELOG.md` rendered on `/changelog`, updated in each
  feature PR.

## Trust and identity

- **T1 Site name and logo · P2 · Decision D7** — then update the header, title template,
  manifest, OG image and favicon.
- **T2 Browser support · P3 · Ready** — feature-detect `Worker`, module workers,
  `OffscreenCanvas` and `createImageBitmap`. If something is missing, show "This browser is too
  old for this tool. Try a current version of Chrome, Firefox, Safari or Edge." State support on
  the FAQ.

## Design

- **X1 Redesign · P2 · Decision D7** — visual identity (name, logo, type, colour), layout for
  several tools and content pages, empty states, motion. Starts from your brief: mood,
  references, what to keep.

## Quality

- **Q1 Accessibility checks in E2E · P1 · Ready** — `@axe-core/playwright` (dev dependency):
  scan the empty page, a list with details, an error state and the done state; fail on serious
  or critical issues. Content pages get added to the same test as they land.
- **Q2 Cross-browser E2E · P2 · Ready** — Firefox and WebKit projects in
  `playwright.config.ts`. CI installs them; locally only Chromium exists, so the config skips
  projects whose browser is missing. Fix or document real differences.
- **Q3 Lighthouse · P2 · Ready** — `@lhci/cli` in CI against `scripts/serve-dist.mjs` (not the
  preview, to avoid waiting on Netlify). Assert performance ≥ 0.95, accessibility 1, best
  practices ≥ 0.95, SEO ≥ 0.95.
- **Q4 Mobile pass · P2 · Ready** — E2E at 320×640 and with iPhone emulation: no horizontal
  scroll, touch targets ≥ 44 px (icon buttons are 32 px today: make them `p-2.5`), the file
  picker works. Screenshots attached to the PR.
- **Q5 Visual regression · P3 · Ready · Depends X1** — Playwright `toHaveScreenshot` for the
  empty, list, error and done states, light and dark, Chromium only. Baselines are generated in
  CI (Linux fonts) and uploaded as an artifact; update them in the PR.
