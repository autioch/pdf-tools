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

Answered on 2026-12-09:

- D1 stays the codified default under the new workstyle rule ("always ask before push/deploy"
  applies outside Ready items and small changes).
- **D10** files with owner-only passwords: **(c)**, keep the restrictions in the result by
  default, with a checkbox to remove them (only for files the visitor may change). → F36.
- **D11** releases and self-hosting: **no**. S7, S8 and C10 dropped; R2's findings stay below
  for reference.
- **D12** features: the basics: password (F22), D10 checkbox (F36), fit pages to one size (F27),
  page numbers (F23), title and author (F24), drop anywhere (F21). The rest stays proposed.
- **D13** Word to PDF: **don't build**; when an Office file is dropped, explain how to save it
  as PDF. → F35.
- **D14** cryptographic signing: **not now**; revisit when `@libpdf/core` matures.
- **D15** on-device AI and WebMCP: not now. `llms.txt` yes (A1).
- Repo security settings (secret scanning, push protection, Dependabot security updates):
  approved, but the GitHub proxy refuses settings writes from the agent. → Q12, for the
  maintainer.

Answered on 2026-12-10, after the Ready list was done:

- **D16** content pages (D6) start now, as Ready, in the order B1, B2, S6, B4, C1 with C3, C2,
  C6, C4, C5, C9, C8; plain markup, design later (X1).
- **D17** proposed features made Ready: F33 result report, F26 remove blank pages, F30 flatten
  forms and notes, F34 more image formats. T2 browser support now as well. Order: T2, F34, F33,
  F30, F26, then the content pages.
- **D18** options in the interface: a growing number of options is accepted while features are
  still being added. Once the feature set is complete, decide what stays visible and what folds
  away, the way the file cards already fold their details (X3/X1). Each option adds code too
  (state, view, protocol, tests), but in small, separate pieces. Automatic safety steps
  (removing scripts, attachments and launch actions) stay without an option.
- **D19** shrinking images: the visitor chooses. With "Make it smaller" on, a second option
  keeps diagrams and screenshots sharp: images with few colors are scaled down and stored
  lossless instead of as JPEG. → F37. Background in R4 below.
- **D20** memory: send files to the worker one at a time and free each one after its pages
  are copied. Ready, after F26. → T4.
- **D21** a privacy line under the heading: yes, but only claims the code guarantees. No "100%",
  no slogan fragments. "No limits" meant the number of uses (the maintainer, 2026-12-11), which
  is true and is said plainly: free to use as often as you like. → C10.
- **D22** the main-thread budget may grow by a few KB when a feature needs it (2026-12-11),
  with the reason in the PR.
- **D23** F26 (remove blank pages) counts a page as blank under 0.02% ink, not the 0.5% in its
  spec (2026-12-11, agent's default, reversible). Measured on pages drawn 150 px wide with the
  edge bands left out: a page holding one word ("Example", a scanned "pdf.js") has 0.1–0.3%,
  "Signed: Ann" 0.08%, a page number or scanner noise 0%. At 0.5% those pages would be offered
  for removal.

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

## R1 Licences, patents and trademarks (2026-12-09)

Desk research, not legal advice. Sources are listed at the end of each point.

### The PDF standard and patents

- **ISO 32000-1 (PDF 1.7)**: Adobe grants everyone a royalty-free licence to its patent claims
  that are necessarily infringed by implementing the standard. It covers ISO 32000-1:2008 only;
  later editions and specs that build on it are excluded by its own text. Everything we do
  (read, merge, split, rotate, decrypt with a password, compress, add a text layer) is in PDF
  1.7. [Adobe ISO 32000-1 Public Patent License](https://www.adobe.com/pdf/pdfs/ISO32000-1PublicPatentLicense.pdf),
  [PDF Association, 2011](https://pdfa.org/adobe-resolves-patent-questions-on-iso-32000/).
- **ISO 32000-2 (PDF 2.0)**: free to download from the PDF Association (sponsored by Adobe,
  Apryse and Foxit; each copy is stamped with the reader's name). I found no public Adobe patent
  licence for it like the one for 1.7. We don't write any PDF 2.0-only feature, so this doesn't
  affect us now; check again before adding one. [Sponsored standards](https://pdfa.org/sponsored-standards).
- **Not covered**: XFA forms and Acrobat JavaScript are Adobe extensions outside ISO 32000. We
  don't implement either (scripts are removed, D9).
- **Conclusion**: no patent restriction on what the site does today.

### The "PDF" and "Acrobat" names

- Adobe's trademark list includes "Adobe PDF", "Acrobat" and the PDF logo. Its guidelines ask
  third parties not to put Adobe marks in their product, company or domain names, and to use
  marks as adjectives ("PDF file", never "a PDF-er"). [Adobe trademark guidelines](https://www.adobe.com/legal/permissions/trademarks.html).
- "PDF" on its own is the name of an open ISO format and is used descriptively across the
  industry (pdf.js, pdf-lib, PDF Association). Describing what the site does ("Merge PDF files")
  is plain descriptive use.
- **For us**: never use "Acrobat", "Adobe" or the PDF logo, and don't suggest a link to Adobe.
  The name "PDF Tools" and the domain `pdf.jakub.page` are descriptive. For D7 a name that doesn't
  start with "PDF" is the safer choice, but nothing forces a change now.

### Licences of what we ship

Everything the browser downloads, and its licence:

| Part                                                                         | Licence                                                                              | Shipped as               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------ |
| `@cantoo/pdf-lib` and its deps `fflate`, `culori`, `node-html-better-parser` | MIT                                                                                  | PDF worker bundle        |
| `tslib`                                                                      | 0BSD                                                                                 | PDF worker bundle        |
| `pdfjs-dist`                                                                 | Apache-2.0                                                                           | render worker bundle     |
| pdf.js standard fonts: Foxit (`*.pfb`)                                       | BSD-3-Clause style (PDFium)                                                          | `/pdfjs/standard_fonts/` |
| pdf.js standard fonts: Liberation Sans                                       | GPL-2.0 with the font exception (Red Hat EULA)                                       | `/pdfjs/standard_fonts/` |
| pdf.js image decoders: OpenJPEG, JBIG2 (PDFium), QCMS                        | BSD-2-Clause, BSD-3-Clause style, MIT; pdf.js wrappers Apache-2.0, BSD, MIT          | `/pdfjs/wasm/`           |
| `tesseract.js`, `tesseract.js-core` (Tesseract and Leptonica in WASM)        | Apache-2.0 (Leptonica: BSD-2-Clause style)                                           | `/_astro/`, `/ocr/`      |
| `eng`, `pol` language data                                                   | npm says MIT; the data comes from `tesseract-ocr/tessdata_best`, which is Apache-2.0 | `/ocr/*.traineddata.gz`  |
| our own code                                                                 | MIT (`LICENSE`)                                                                      | everything else          |

- All of these allow use and redistribution on a public website. None is copyleft for our code:
  the Liberation exception covers documents that use the font, and we only serve the font file
  unchanged, with its licence next to it.
- **Gap**: the minified bundles in `/_astro/` carry no licence or copyright notices (the
  minifier removes them). MIT and Apache-2.0 both require the notice to travel with copies, so we
  currently fall short for pdf-lib, fflate, culori, node-html-better-parser, pdf.js and
  tesseract.js. The files under `/pdfjs/` and `/ocr/` already have their licence files next to
  them. → C7, done on 2026-12-09: Vite 8's `build.license` turned out to cover only the
  main-thread bundle, not the workers that hold pdf-lib and pdf.js, so `scripts/licenses.mjs`
  writes `/licenses.txt` instead (linked from the footer).
- `tessdata_best` should be credited as Apache-2.0 even though the npm package says MIT.

### Files that open without a password (owner password only)

- Such a file is encrypted with an empty user password; its owner password only sets flags
  (no printing, no copying, no editing). Anyone can open it, and the flags are honoured only if
  the program chooses to: the PDF spec says nothing in the encryption enforces them, and readers
  are asked to respect them. Most tools (qpdf, pikepdf, Chrome's viewer for display) can drop
  them. [qpdf: encryption](https://qpdf.readthedocs.io/en/12.2/encryption.html),
  [pikepdf: security](https://pikepdf.readthedocs.io/en/latest/topics/security.html).
- **Legal side**: the EU InfoSoc Directive (art. 6) protects "effective technological measures",
  including copy controls (the US DMCA covers access controls). Whether owner-password flags
  count as "effective" when every free tool ignores them is unsettled, and I found no case law
  either way. Art. 6(2) also targets tools "primarily designed" to get around such measures; ours
  is a merge tool, but it does drop the flags today without the visitor asking.
  [Directive 2001/29/EC art. 6](https://www.legislation.gov.uk/eudr/2001/29/article/6),
  [Sklyarov/ElcomSoft history](https://blog.elcomsoft.com/2026/07/the-long-strange-history-of-pdf-insecurity-and-the-arrest-that-made-it-personal/).
- The visitor's own files (bank statements, invoices) are the normal case, and there's no harm in
  merging those. The risk is for files whose author set the limits on purpose (e-books, paid
  reports).
- `@cantoo/pdf-lib` can encrypt (`encrypt()` with an owner password and permissions), so we could
  keep the same limits in the result. → D10.

## R2 Safe for companies (2026-12-09)

What an IT or security team would want before letting staff use the site, and what we can
offer. Sources are listed at the end of each point.

### What we can already say (draft for a "for IT" page)

- **Data flow**: the page is static files. Files are read in the browser and processed in Web
  Workers. The result is saved with a download. Nothing is uploaded: the CSP has
  `connect-src 'self'` and no third-party origin anywhere, so the browser itself blocks any
  request to another site. E2E tests fail on any request that leaves the origin.
- **Storage**: no cookies, no `localStorage`, no IndexedDB (OCR runs with `cacheMethod: 'none'`).
  The service worker's Cache Storage holds only the site's own files (page, scripts, pdf.js
  fonts, OCR engine and language data), never user files.
- **Network after load**: OCR and the page renderer fetch their own files from the same origin
  on first use. After that the site works offline.
- **Hosting**: Netlify serves the files. Like any web host it sees the visitor's IP address and
  user agent in its access logs, but never file contents or file names.
- **Headers**: strict CSP without `'unsafe-inline'` or `'unsafe-eval'` (only
  `'wasm-unsafe-eval'`, D4), `frame-ancestors 'none'`, COOP/COEP/CORP, HSTS, `no-referrer`, a
  restrictive `Permissions-Policy`.
- **Code**: open source (MIT), public repository, every change through a PR with CI.

### Reproducible builds (checked)

- Two local builds of the same commit are byte-identical (51 files).
- My local build matched production (built by Netlify on another machine) on every file
  compared: 15 of 15, everything except the copied `/ocr/` and `/pdfjs/` files, which come
  unchanged from npm.
- So anyone can check the live site against the source: build the tagged commit, then hash both
  copies. A script can do this without a build if releases publish a `SHA256SUMS` file.

### Releases, SBOM and provenance

- **Releases**: on a `v*` tag, CI builds `dist/`, zips it with the server config (below), writes
  `SHA256SUMS` and attaches all of it to a GitHub release.
- **SBOM**: `npm sbom --sbom-format cyclonedx --omit dev` works (npm 10.9; CycloneDX 1.5). Today
  it lists 206 components, because Astro, Tailwind and Vite sit in `dependencies` even though
  they only run at build time. Moving them to `devDependencies` makes the SBOM list what
  actually ships (pdf-lib, pdf.js, tesseract.js and their few dependencies).
- **Provenance**: GitHub artifact attestations (`actions/attest-build-provenance`, permissions
  `id-token: write`, `attestations: write`) are free for public repositories; ours is public.
  Anyone can check a downloaded ZIP with `gh attestation verify <file> --repo autioch/pdf-tools`.
  [GitHub docs](https://docs.github.com/en/actions/concepts/security/artifact-attestations),
  [attest-build-provenance](https://github.com/actions/attest-build-provenance).
- **Live check**: `scripts/verify-deploy.mjs <version>` fetches every file in a release's
  `SHA256SUMS` from https://pdf.jakub.page and compares hashes.

### Self-hosting

- `dist/` is plain static files; what matters is serving it with the same headers. We already
  parse `netlify.toml` in `scripts/serve-dist.mjs`. The same parser can write an nginx config
  and a Caddyfile into the release ZIP, so a company can host its own copy on an internal domain.
- A container image (nginx-unprivileged with `dist/` and the generated config) is easy too, but
  it means publishing to a registry and keeping the base image patched. ZIP first; a container
  only if someone asks.

### Pinning the site with browser policies or a proxy

- **Chrome/Edge**: `URLAllowlist` takes precedence over `URLBlocklist`, so an allow-only setup is
  `URLBlocklist: ["*"]` plus `URLAllowlist: ["pdf.jakub.page"]` (or the internal copy's host).
  [Chrome Enterprise help](https://support.google.com/chrome/a/answer/7532419),
  [filter format](https://support.google.com/chrome/a/answer/9942583).
- **Firefox**: the `WebsiteFilter` policy (`Block` and `Exceptions` match patterns).
  [Firefox policy reference](https://firefox-admin-docs.mozilla.org/reference/policies/).
- **Proxy**: the site only ever requests its own origin, so a proxy rule allowing
  `pdf.jakub.page` (GET only) is all it needs. A company that wants to pin a version should
  self-host a release; a public website can't be pinned to a version from outside.

## R3 Competitors and browser abilities (2026-12-09)

The comparison table lives on the unlisted page `/research/` (`src/pages/research.astro`):
`noindex, nofollow` in a meta tag and an `X-Robots-Tag` header, no canonical link, no script,
nothing links to it (an E2E test checks the last two). Every row links to its sources.

- Every popular web tool (Acrobat online, iLovePDF, Smallpdf, PDF24, Sejda) uploads files and
  deletes them after 1–2 hours. Only desktop apps, the browsers' own viewers, self-hosted
  Stirling PDF and this site keep files on the device.
- Free web tiers ration use: Smallpdf about 2 tasks a day, Sejda 3 an hour with 50 MB / 200
  pages, iLovePDF per-tool size caps. PDF24 has no limits and EU servers, but uploads; its
  offline app is Windows only.
- Browsers now fill forms, annotate and sign; Firefox's viewer also reorders, deletes and
  exports pages. Merging separate files, splitting, shrinking and OCR still need a tool.
- Features worth adding, as proposals: see D12 in `BACKLOG.md` and the second table on the page.

## Q6 Security header scanners (2026-12-09)

- **Mozilla Observatory** (API v2, algorithm 6) on `pdf.jakub.page`: **A+, 150 points, 12 of 12
  tests passed**. CSP without unsafe sources, COEP `require-corp`, COOP `same-origin`, CORP
  `same-origin`, no CORS, `Referrer-Policy: no-referrer`, HSTS (the `.page` TLD is preloaded in
  browsers, so the scanner counts it as preloaded), `nosniff`, framing blocked through CSP
  `frame-ancestors 'none'`. No cookies; SRI not needed because every script comes from our
  origin. [Report](https://developer.mozilla.org/en-US/observatory/analyze?host=pdf.jakub.page).
- **securityheaders.com** refuses requests from the cloud machine I work on (HTTP 403, also from
  a real browser), so I couldn't run it. Its checks (CSP, HSTS, X-Frame-Options or CSP
  `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) are all
  covered by our headers, so it should give A+ as well. To check by hand:
  https://securityheaders.com/?q=pdf.jakub.page&followRedirects=on
- Nothing to fix. The headers come from `netlify.toml` and the E2E server uses the same file,
  so a change that breaks the CSP fails the tests.

## Research batch 2 (2026-12-09)

The maintainer's questions from 2026-12-09, one section each. Library comparison in its own
file: [pdf-libraries.md](pdf-libraries.md).

### Test files: do we need real PDFs and expected outputs?

- Today: fixtures are generated in code (`lib/pdf/test-utils.ts`), so they're small, legal and
  exact, but they only contain what we thought to put in. Real files break in ways we don't
  imagine (broken xref tables, odd fonts, JBIG2 scans, incremental updates, huge pages).
- **Expected outputs ("golden files") aren't worth it**: our output bytes change with every
  library update (object order, compression) while staying correct, so byte diffs fail for
  nothing. Check **properties** instead:
  1. an independent parser accepts the result: `qpdf --check` (via `@neslinesli93/qpdf-wasm`,
     dev only) and pdf.js loads it without warnings;
  2. the facts match: page count, page sizes and rotation, text per page (pdf.js text
     extraction), fonts still embedded, form fields, links, outline, no JavaScript or actions;
  3. pages look the same: render each page before and after with pdf.js and compare pixels
     (small tolerance). This catches lost images, fonts and rotation.
- **Comparing with other tools isn't needed**: an independent validator (qpdf) plus the render
  comparison already tells us the file is valid and unchanged. veraPDF would matter only if we
  promise PDF/A.
- **Real files**: a small corpus of public, licence-clear files (pdf.js's test corpus is
  Apache-2.0; the PDF Association and veraPDF corpora are CC-BY), listed with source and licence
  in `e2e/corpus/README.md`. Commit only small ones (a few MB in total); download larger ones in
  CI by URL and checksum. Never personal files. → Q8 (done 2026-12-09: `e2e/corpus/`, checked by `src/lib/pdf/corpus.test.ts`).

### Drop files anywhere on the page

- Today only the dashed box accepts drops; dropping elsewhere makes the browser open the file
  and leave the page. Fix: listen for `dragover`/`drop` on `document`, show a full-page overlay
  while dragging, and always `preventDefault` so a missed drop never navigates away. Keyboard
  and click flows stay as they are. Must not fight the list's drag-to-reorder (it uses pointer
  events, not HTML drag and drop, so no clash). → F21.

### How AI can use the site

Two separate questions:

1. **AI agents using the site for someone.** Agents that drive a browser can already use it.
   Helping them:
   - `llms.txt` (a plain description of what the site does and its limits) and good semantic
     HTML; both cheap. Our accessible names already help agents too.
   - **WebMCP** (`document.modelContext`, before Chrome 150 `navigator.modelContext`) lets a page
     offer tools (e.g. "merge these files") to the browser's agent. It's in a Chrome origin trial
     since Chrome 149 (May 2026), only Gemini in Chrome uses it, the API moved once already, and
     using it needs an origin-trial token. Too early; check again in mid-2027.
     [Chrome 149 overview](https://dev.to/thousand_miles_ai/webmcp-in-chrome-149-web-pages-get-a-tool-api-for-ai-agents-bfi).
   - An AI that only has the files (a chatbot) can't use the site: there is no API, by design.
2. **AI features inside the site.** Only on-device AI fits the privacy promise. Chrome's
   Summarizer API is stable since Chrome 138 and the Prompt API since 148 (Gemini Nano, or Phi in
   Edge), but desktop only, with a one-time model download and 22 GB free disk. Possible
   features: a summary of a file, suggested file names, "what is this document". Works only for
   part of the visitors and must fall back silently.
   [Chrome built-in AI](https://developer.chrome.com/docs/ai/built-in-apis).
   Cloud AI is out: it would send file contents away. → A1 (llms.txt), D15 (on-device AI).

### Which checks we have, and which are missing

| Area           | Have                                                                                                            | Missing                                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Code quality   | Prettier, ESLint with module boundaries, `astro check` (strictest TS), unit tests                               | coverage report (optional)                                                                                                                  |
| Behaviour      | E2E in Chromium, Firefox, WebKit; mobile viewport; offline                                                      | real-file corpus and output validation (Q8)                                                                                                 |
| Performance    | bundle budgets; Lighthouse CI (perf ≥ 0.95)                                                                     | —                                                                                                                                           |
| Accessibility  | axe in E2E (serious/critical fail); Lighthouse a11y = 1; keyboard tests                                         | manual screen-reader pass (with the redesign)                                                                                               |
| Web security   | CSP and headers from one file, tested in E2E; console-error and outside-request guards; Observatory A+ (manual) | header check in CI (assert the deployed preview's headers), CodeQL, **secret scanning and Dependabot security updates are off on the repo** |
| Supply chain   | lockfile, Dependabot weekly, licence file                                                                       | `npm audit signatures`, OSV-Scanner on PRs, review of new transitive packages (R4 folded into Q9)                                           |
| PDF security   | scripts, launch and submit actions, attachments removed (D9); encrypted files handled                           | malicious-file corpus (Q8); output check that nothing new appears (R4 → Q8)                                                                 |
| Markup and SEO | Lighthouse SEO/best practices                                                                                   | HTML validation (Nu validator, `vnu-jar` in CI), link check; `llms.txt` (A1)                                                                |
| UI/UX          | —                                                                                                               | visual regression (Q5, after the redesign), fresh-eyes review (X3)                                                                          |

"AI ready" scanners mostly check `llms.txt`, `robots.txt` rules for AI crawlers, structured
data and semantic HTML; A1 covers that.

### What can go wrong when working with PDFs

Already handled: encrypted files, field-name clashes when merging forms (renamed `f2.total`),
outlines and tagged structure carried over, page rotation, scripts and risky actions removed,
attachments dropped, size warnings (D8). Still to watch:

- **Broken files**: bad xref tables, wrong offsets, truncated downloads. pdf.js repairs a lot,
  pdf-lib less; a file that renders may still fail to merge. Error messages must name the file
  (they do); a "repair" path via qpdf-wasm is possible.
- **Huge or hostile files**: decompression bombs, deep object nesting, thousands of pages, giant
  images. Workers protect the page; memory can still run out. The size limits (D8) and a page
  limit for thumbnails help.
- **Page boxes**: MediaBox vs CropBox vs `/Rotate` and `/UserUnit`; inherited attributes from the
  page tree. Getting these wrong shifts or crops pages in the result.
- **Fonts**: missing fonts (not embedded) render differently elsewhere; subset fonts with the same
  name in different files must not be merged as one (our dedupe compares bytes, which is safe).
- **Colour**: CMYK and ICC-based images; JPEG 2000 and JBIG2 scans; re-encoding them in "Make it
  smaller" must keep colours right.
- **Interactive parts lost on merge**: named destinations, page labels, optional content
  (layers), form calculations (JavaScript, removed on purpose), XFA forms (never carried).
- **Digital signatures**: any change invalidates them. We should warn when a signed file is
  added (not done yet → part of F33).
- **PDF/A and PDF/UA**: merging keeps neither guaranteed. Don't claim them.
- **Metadata leaks**: old XMP metadata, document IDs, edit history from incremental saves. We
  write a new file, so old revisions go; check that old XMP doesn't survive (Q8).
- **Text extraction**: ligatures, missing ToUnicode maps; matters for OCR detection and excerpts.
- **Images**: EXIF orientation (handled: rotated JPEGs are redrawn upright), HEIC only where the browser decodes it,
  transparency in PNG.

### What files can go into a PDF

| Input                        | Today                                 | Possible                                        | Notes                                                                                       |
| ---------------------------- | ------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------- |
| PDF                          | yes                                   |                                                 |                                                                                             |
| JPEG, PNG, WebP              | yes                                   |                                                 | WebP is re-encoded by the browser.                                                          |
| HEIC/HEIF                    | where the browser decodes it (Safari) |                                                 | A WASM decoder would cost ~1 MB; not worth it now.                                          |
| GIF, BMP, AVIF               | no                                    | yes, cheap: the browser decodes them            | Draw to a canvas, embed as PNG/JPEG. GIF: first frame.                                      |
| TIFF (multi-page scans)      | no                                    | yes, with a small decoder (`utif`, MIT, ~30 KB) | Common from office scanners and fax; one page per TIFF frame.                               |
| SVG                          | no                                    | risky                                           | pdf-lib can draw SVG, but SVG can reference outside files; rasterising via canvas is safer. |
| Plain text / Markdown        | no                                    | yes                                             | Lay out with an embedded font (Polish letters need a real font, ~100 KB+).                  |
| Word, Excel, PowerPoint, ODF | no                                    | not well (see below)                            |                                                                                             |
| HTML, e-mail                 | no                                    | no                                              | The browser's own Print → Save as PDF does it better.                                       |

→ F34 (GIF, BMP, AVIF, TIFF), text later if asked.

### Auditing the finished PDF in the browser

- After saving, run our own inspector on the result in the worker and show a short report:
  pages, size, page sizes, fonts embedded or not, text searchable (per page), forms, links,
  bookmarks kept, encryption, metadata written, "no scripts or attachments". Plus a warning
  when a source file was digitally signed (signature no longer valid).
- Add an independent check: pdf.js loads the result and reports warnings; optionally
  `qpdf --check` via WASM (443 KB, lazy) for a structural verdict.
- "Open the result" (a `blob:` URL in a new tab, the browser's viewer) lets people look before
  sending it on. Navigation isn't limited by our CSP; the blob stays on the device. → F33.

### Word to PDF

- No good in-browser option exists. LibreOffice in WebAssembly (ZetaOffice) needs about
  32 MB of engine plus 15 MB of data in its best published build, and is meant to load from their
  CDN, which our CSP forbids; self-hosting means tens of MB per visitor.
  [ZetaOffice talk, SFSCON 2024](https://sfscon.it/wp-content/uploads/2024/11/17307577791742024-11-08-Moritz-Duge-Allotropia-LibreOffice-JavaScript-WebWidget-SFSCON-2024.pdf).
- `mammoth` (BSD-2) turns DOCX into simple HTML: headings, lists, tables, images, but no page
  layout, headers, footers or exact fonts. Printing that to PDF looks nothing like the original.
- Everyone who has a .docx has a program that saves PDF: Word ("Save as → PDF"), LibreOffice,
  Google Docs ("Download → PDF"), Pages, and phones' share sheets ("Print → Save as PDF").
- **Recommendation: don't build it.** When someone drops a Word, Excel or PowerPoint file, say
  how to save it as PDF in their program, then add the PDF. → D13.

### "Sign with Adobe", signatures and stamps

- **Acrobat Sign** (and every "request signatures" service: DocuSign, Smallpdf Sign) uploads the
  file to the vendor's cloud and e-mails signers. It always leaves the device, so it can't be
  part of this site. A link out is possible but sends people to the opposite of our promise.
- **Image signature or stamp** (a picture of a signature or a company stamp placed on a page):
  fully local, easy for the PDF part (pdf-lib draws a PNG with transparency at a position and
  size). The work is the placement UI: click a page, drag and resize the image, keyboard
  alternative (page number, position presets, size). Legally it's a simple electronic signature
  at best; we must not call it a "digital signature". → F28.
- **Cryptographic signature** (PAdES, what Adobe Reader shows as "signed by …"): needs the
  signer's certificate and private key. In the browser that means loading a `.p12`/`.pfx` file
  and its password into page memory: technically possible (`@libpdf/core` signs with WebCrypto),
  but vendors warn it exposes the key, and qualified signatures (eIDAS, Polish "podpis
  kwalifikowany") need a smart card or a remote signing service, which a browser page can't
  reach. → D14, recommended: not now.

### Password and encryption

- In PDF they're the same thing. Setting a **user password** (needed to open) encrypts the
  content with a key derived from that password: AES-256 in current PDF. Without the password
  the file is unreadable, by anyone.
- An **owner password** alone (no user password) also encrypts the file, but with an empty user
  password, so anyone can open it; it only stores permission flags (print, copy, edit) that
  programs may honour (R1, D10).
- `@cantoo/pdf-lib` encrypts with AES-256 by default (`encrypt({ userPassword, ownerPassword,
permissions })`; RC4 only if forced). So "add a password" = one option on the output: a
  password field (twice, or a show toggle), AES-256, and a note that a lost password can't be
  recovered. → F22.

### One page size for all pages

- A PDF page has a physical size in points (1/72 inch), separate from image resolution. A 100
  dpi and a 300 dpi scan of an A4 sheet should both be A4 pages (595 × 842 pt); the 300 dpi one
  just holds a sharper image. So scaling to one size doesn't touch DPI.
- Where it helps: scanners or phone apps that write the wrong page size (e.g. a 300 dpi image
  placed at 72 dpi gives a 2480 × 3508 pt page, 3.5 times A4), mixed A4/Letter/photo sizes,
  receipts. Fit = scale each page's content to fit the target (A4 or Letter), keep the aspect
  ratio, centre it, keep portrait/landscape per page (or rotate to match).
- Implementation: embed each source page as a form XObject on a new page of the target size
  (pdf-lib `embedPage` + `drawPage` with a scale), which keeps text and vectors sharp. Images
  stay as they are; lowering their resolution is "Make it smaller". Links and form fields need
  their rectangles transformed too, or are flattened. → F27.

## R4 Image formats in PDF and what shrinking does (2026-12-10)

**What PDF can hold** (ISO 32000-2, 7.4 and 8.9): an image is raw samples behind a stream
filter. The image filters are DCTDecode (JPEG), JPXDecode (JPEG 2000, PDF 1.5+), JBIG2Decode (1-bit,
PDF 1.4+) and CCITTFaxDecode (1-bit fax G3/G4). FlateDecode (zlib, lossless; with PNG
predictors it's in effect PNG without the file wrapper), LZWDecode and RunLengthDecode are
general filters that also carry images. PNG, GIF, WebP, AVIF, HEIC and TIFF can't be embedded as
they are: we decode them and store JPEG or Flate (PNG files: pdf-lib unpacks them into Flate
samples, plus an SMask for transparency). Transparency is a separate soft-mask image (SMask).

**What "Make it smaller" does today** (`src/lib/pdf/compress-images.ts`): only 8-bit RGB or gray
images of at least 50 KB, stored as JPEG or as plain Flate, without a soft mask, an image mask
or a Decode array. They are scaled down to the chosen dpi of the page they're on and saved as
JPEG. The original stays if the new copy isn't at least 10% smaller. CMYK, indexed, 1-bit,
JBIG2, CCITT, JPEG 2000 and see-through images are left alone.

**Does the format change matter?** JPEG to JPEG: no, that is just a stronger recompression.
Flate to JPEG: yes, for images that aren't photos. JPEG blurs and rings around sharp edges, so
screenshots, charts, diagrams and scanned text kept as 8-bit gray come out with smudges around
letters and lines. The same pixel count stored losslessly is often smaller than JPEG when the
image has large flat areas and few colors. For photos JPEG is the right choice. → F37 (D19):
an option to keep such images lossless and only scale them down.

**Since F37** (2026-12-11): Flate images with PNG (10–15) or TIFF (2) predictors are read too.
With "Keep diagrams and screenshots sharp" on (the default), a Flate image with at most 256
distinct colors is scaled down and stored as Flate; anything with more colors still becomes
JPEG. A screenshot with smoothed text can have thousands of colors (a sample screenshot sent by
the maintainer had about 11,500), so it counts as a photo. Revisit the rule if that shows up as
smudged text.

**Not planned**: writing JPEG 2000 (no encoder in browsers, poor support in older viewers) and
JBIG2 (the lossy mode is the Xerox number-swapping risk; the lossless encoder would be a large
WebAssembly dependency).
