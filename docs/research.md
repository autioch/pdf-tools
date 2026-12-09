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
