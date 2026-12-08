# Research and decisions

Findings from spikes and research items, and the decisions taken on them. `BACKLOG.md` holds
only the work still to do; when a research item there is finished, its results land here.

## Decisions

Answered on 2026-12-08: **D1–D6, D8 and D9 accepted as recommended**; D7 later. Also decided:
everything stays in the single-page app for now (add files, set options, get the result file);
separate content pages wait until the features are complete and the UI/UX cleanup starts.

Answered on 2026-12-08 (later): D7 at the very end; one light theme only (X2); finished items
are deleted from `BACKLOG.md` in the PR that finishes them; research moves to this file; the
security header scanners may be run against the production domain (Q6). Later the same day:
no HSTS preload (it would cover all of `jakub.page`, takes months to undo, and `.page` is already
HTTPS-only in browsers); F19 shows an estimate only; the table view (F16) has the controls
too; R3's results go to an unlisted `/research` page.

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

## Spike results (2026-12-08)

Measured on 2026-12-08 (gzip -9 sizes). The spike code lived in the session scratchpad; the
numbers and conclusions below are what matters.

- **Active content survives merging today.** A page with `/AA` JavaScript, a `/Launch` link, a
  `/SubmitForm` button and a `/FileAttachment` annotation keeps all of them after `mergePdfs`;
  `/URI` links too. Only the catalog `/OpenAction` is dropped (the catalog isn't copied). Fixed
  by `src/lib/pdf/sanitize.ts` (S1). Note: pdf-lib writes every object in its context, so
  unlinked objects must be pruned (`pruneUnreachable`).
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
