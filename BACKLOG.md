# Backlog

Work still to do, as one flat list in execution order. Research results and past decisions live
in [docs/research.md](docs/research.md) (libraries: [docs/pdf-libraries.md](docs/pdf-libraries.md)).
Visitor-facing text follows the `english-copy` skill.

## Rules

- **Status**: `Ready` (approved, spec complete: work it without asking, D1), `Maintainer` (only
  the maintainer can do it), `Later` (parked: the UI/UX phase, content pages (D6) or the
  identity work (D7)), `Proposed` (not chosen yet; becomes `Ready` only when the maintainer picks
  it).
- **Priority**: **P1** needed for a site people can trust, **P2** makes it complete, **P3** nice to
  have.
- **Order**: top to bottom. An item may start only when everything in its `Depends` is merged.
- **Definition of done**: unit tests for pure code, an E2E test for each new user flow,
  `npm run verify` and E2E green, bundle budgets kept (or raised with the reason in the PR), the
  deploy preview checked with a script (flow works, no console errors apart from Netlify's
  toolbar, no requests leaving the origin), production checked after merge. **Delete the item
  here in the same PR**; add findings as new items.
- Bigger than written? Split it here first, then continue. A choice the spec doesn't cover:
  pick the sensible default, note it in the PR and the report; ask (with options) only when it's
  irreversible or high-blast (see Workstyle in `CLAUDE.md`).

## Open decisions

- **D6 Content pages as separate routes**: accepted, but parked until the features are complete.
  Affects B1, B2, B4, C1–C9.
- **D7 Name, logo and redesign brief**: at the very end. Until then keep "PDF Tools". Needed
  before T1, T3 and X1.

## Items

### Now: Ready, in this order

- **F21 Drop files anywhere on the page · P2 · Ready** — listen for `dragenter`/`dragover`/`drop`
  on `document` (in `@lib/dom`'s drop zone helper), show a full-page overlay with the same text
  as the box while files are dragged over the page, and always `preventDefault` on `dragover` and
  `drop` so a drop outside the box never opens the file in the tab. Ignore drags that carry no
  files (text, links). The box, click and keyboard flows stay. Disabled while merging, like the
  box. E2E: drop on the header and on the file list adds files; dropping text does nothing.
- **L2 Shrink the PDF worker: shim pdf-lib's SVG dependencies · P2 · Ready** — see
  `docs/pdf-libraries.md`. Vite `resolve.alias` (worker build) for `html-entities` (an `encode`
  doing the XML escape of `& < > " '`), `culori` (`converter` for `#rgb`, `#rrggbb` and `rgb()`,
  throwing for anything else) and `node-html-better-parser` (`parse` throws "SVG and HTML drawing
  aren't supported"). Shims live in `src/lib/pdf/shims/` with unit tests that compare them to the
  real packages on our inputs (metadata with `&` and Polish letters, form text). Expected: about
  25–30 KB gzip off the worker; report the measured number in the PR and lower nothing else.
- **Q8 Real-file corpus and output validation · P1 · Ready** — R4's output layer folded in.
  1. `e2e/corpus/`: a few small public files with clear licences (pdf.js test corpus,
     Apache-2.0; veraPDF / PDF Association corpora, CC-BY), each listed in
     `e2e/corpus/README.md` with source URL, licence and what it exercises (broken xref, JBIG2
     scan, CMYK, forms, outline, encrypted, huge page, incremental update). A few MB in total;
     nothing personal. Binary files are allowed here only (update the "don't commit binary
     fixtures" rule in `CLAUDE.md` to say so).
  2. A validation helper for tests: `@neslinesli93/qpdf-wasm` (dev dependency) runs
     `qpdf --check` on every output; pdf.js loads it without warnings; facts match (page count,
     sizes, rotation, text per page, fonts embedded, fields, links, outline); nothing we didn't
     ask for appeared (JavaScript, actions, new annotations, embedded files, unexpected text,
     old XMP metadata).
  3. Render comparison: each output page rendered with pdf.js and compared with the source page
     (pixel tolerance), for merge, split, rotate, fit and shrink.
     Runs in the Node unit suite where possible (faster than E2E).
- **Q9 Supply-chain checks in CI · P2 · Ready** — R4's dependency layer. `npm audit signatures`,
  `lockfile-lint` (only `registry.npmjs.org`, https), OSV-Scanner (`google/osv-scanner-action`)
  on PRs and weekly, CodeQL for JavaScript/TypeScript (free on public repos). Pin actions by
  SHA. Fail on high/critical; document how to accept a false positive.
- **Q10 Markup and link checks · P3 · Ready** — validate `dist/**/*.html` with the Nu HTML
  checker (`vnu-jar`, needs Java: run it in the `verify` job, not the Playwright container) and
  check links in `dist/` (internal ones offline; external ones weekly, not on every PR).
- **A1 `llms.txt` · P3 · Ready** — `public/llms.txt`: what the site does, what it can't do, that
  files never leave the device, that there's no API (an agent must use the page like a person),
  links to the licence list and the repository. Keep `robots.txt` open. A test checks the file is
  served as `text/plain`.
- **F22 Protect the result with a password · P1 · Ready** — an output option "Protect with a
  password": a password field with a show toggle and a note that a lost password can't be
  recovered. Encrypt with AES-256 via `@cantoo/pdf-lib` `encrypt({ userPassword,
ownerPassword })` (owner password random, never shown; all permissions allowed unless F36
  says otherwise). Applies to the merged file and to every PDF in a split ZIP. Empty password →
  the merge button stays enabled but the option is treated as off, with a hint. Tests: unit
  (encrypted output opens only with the password), E2E (save, reopen in our tool asks for the
  password).
- **F36 Keep a file's print/copy/edit restrictions · P2 · Ready** (D10 (c)) — when a source opens
  without a password but carries an owner password with restrictions, the result gets the same
  restrictions (encrypted with a random owner password nobody sees, empty user password;
  several such files → the strictest combination). The notice on the card says so. A checkbox
  appears in the output options only when such a file is present: "Remove the restrictions (only
  for files you have the right to change)". With F22 the same encryption carries both. Tests:
  unit (permissions copied, strictest set), E2E (checkbox shown only then, both outcomes).
- **F24 Title and author of the result · P3 · Ready** — two optional text fields under the output
  file name: Title (placeholder: the file name, which is today's default) and Author (empty =
  none). Written to the document info and XMP. Split: each part gets the title plus " (part n)".
  Tests: unit and E2E (values in the saved file).
- **F23 Page numbers · P2 · Ready** — output option "Add page numbers", position select (bottom
  centre (default), bottom right, top right). Drawn with the standard Helvetica font in digits
  only (no font embedding), 10 pt, 24 pt from the edge, respecting `/Rotate` and the CropBox. They
  count the result's pages; in a split each part starts at 1. Tests: unit (text extracted at the
  right place on rotated and cropped pages), E2E.
- **F27 Fit all pages to one size · P2 · Ready** — output option "Page size": Keep as is (default),
  A4, Letter. Each page whose size differs from the target by more than 1 pt is placed as an
  embedded page (`embedPage` + `drawPage`) scaled to fit, centred, keeping its orientation
  (landscape pages become landscape A4). Text and drawings stay vector; images aren't resampled.
  Links and form fields on resized pages stop working (they'd need transformed rectangles): a
  hint says so when such pages are present. Tests: unit (sizes, content scale, untouched pages
  keep their annotations), E2E.
- **F35 Office files: explain how to save as PDF · P2 · Ready** (D13) — detect Word, Excel,
  PowerPoint and OpenDocument files by content (ZIP with `word/`, `xl/`, `ppt/` or an ODF
  `mimetype`; OLE `D0 CF 11 E0` for old formats) and show an error card that says how to save
  them as PDF in Word, LibreOffice, Google Docs and on a phone, then add the PDF. No conversion.
  Tests: unit (detection), E2E (message per type).
- **Q12 Turn on GitHub security features · P1 · Maintainer** — the agent can't change repository
  settings. Settings → Advanced Security (or "Code security"): Dependabot alerts on, Dependabot
  security updates on, Secret Protection (secret scanning) on with push protection. Free for a
  public repository.

### Later: proposed features (not chosen yet)

- **F33 Result report · P2 · Proposed** — after saving, inspect the result in the worker and
  show: pages, size, fonts embedded, searchable text, forms, links, bookmarks, encryption,
  metadata, "no scripts or attachments"; warn when a source was digitally signed (the signature
  no longer holds); "Open the result" in a new tab (`blob:` URL).
- **F34 More image formats · P3 · Proposed** — GIF (first frame), BMP and AVIF through the
  browser's decoder; multi-page TIFF with a small decoder (`utif`, MIT).
- **F25 Pages as images · P3 · Proposed** — export chosen pages as JPEG/PNG in a ZIP (pdf.js
  renders, our ZIP writer packs).
- **F26 Remove blank pages · P3 · Proposed** — detect from rendered thumbnails, suggest, the
  visitor confirms.
- **F28 Signature or stamp image · P2 · Proposed** — place a PNG on a page (click, drag, resize,
  keyboard presets). Not a digital signature, and the copy must say so. Needs a placement UI.
- **F29 Text watermark · P3 · Proposed**
- **F30 Flatten forms and notes · P3 · Proposed**
- **F31 Split by size or by bookmarks · P3 · Proposed**
- **F32 Redact · P3 · Proposed** — real removal of text and images; easy to get wrong, needs
  careful tests (PDFium WASM is a candidate engine).
- **F15 Drag page tiles into order · P3 · Later** — left out of F5: "Keep the order I type" allows
  repeats, so one tile can't stand for one position in the result. Needs a design where the grid
  shows the output sequence (one tile per copy) next to the source pages. Then `bindSortable` on
  that sequence.
- **A2 WebMCP tools · P3 · Later** — offer "merge"/"split" to in-browser agents once the API
  leaves its origin trial (check mid-2027).
- **D14 Cryptographic signing (PAdES) · Later** — not now (2026-12-09); revisit when
  `@libpdf/core` is stable.

### Later: site basics and content pages (D6)

All copy goes through the `english-copy` skill. Each page uses `BaseLayout`, has its own title
and description, and is linked from B1. Facts need sources linked inline.

- **B1 Navigation and footer links · P1** — header: site name (home link) plus "About" and
  "Privacy". Footer: Privacy, About, FAQ, Tips, Licences, Source code. The active page gets
  `aria-current="page"`. On mobile the links wrap; no hamburger menu.
- **B2 404 page · P1 · Depends B1** — `src/pages/404.astro` in the same layout: one short line
  ("There’s nothing at this address.") and a link to the home page.
- **B4 SEO · P2 · Depends B1** — `@astrojs/sitemap`, a canonical link, unique titles and
  descriptions per page, a `WebApplication` JSON-LD block (data, not executed, so the CSP allows
  it), an Open Graph image (1200×630 PNG rendered from an SVG by a script and committed).
- **S6 `/.well-known/security.txt` · P2 · Depends B1** — `Contact:` pointing at the repo's GitHub
  security advisories page, `Expires:` one year ahead, `Preferred-Languages: en, pl`,
  `Canonical:`. Add an item to renew `Expires`.
- **C1 Privacy · P1** — what happens to files (read in the browser, processed in a worker, never
  sent; the CSP `connect-src 'self'` enforces it); what Netlify logs (IP, user agent, URL, time;
  no file contents); no cookies or analytics; what the offline cache stores; a "Last updated"
  date.
- **C2 About · P1** — who makes it, why (distrust of upload sites), how it works in plain words,
  what it doesn't do (no cloud, no accounts), MIT licence.
- **C3 Check it yourself · P1** (a section on Privacy) — DevTools Network tab steps for Chrome,
  Firefox and Safari; load the page, go offline, merge; the source code link.
- **C4 Tips · P2** — remove a password you know, shrink a PDF, scan to PDF on a phone, merge on a
  phone. A note that we don't help with passwords you don't own.
- **C5 PDF facts · P2** — history (Adobe 1993, ISO 32000-1:2008, ISO 32000-2:2020), what's inside
  a PDF, why PDFs can run scripts, PDF/A. Sources: ISO, Adobe, PDF Association.
- **C6 FAQ · P2** — Is it free? Limits? Password-protected files? Offline? Which browsers
  (E2E runs in Chromium, Firefox and WebKit)?
- **C8 Changelog · P3** — a hand-kept `CHANGELOG.md` rendered on `/changelog`.
- **C9 How each feature works · P2** — collects every question the maintainer asks about how
  PDF and our features work, answered in plain words. So far: what "Other" in the size bar is
  (structure, metadata, annotations and forms, bookmarks, colour profiles, attachments, space
  left by edits; see F20); why some files have a password that only limits editing (bank
  statements; we open them without one). One section per feature (merge, split, pages, rotate,
  passwords, make smaller, OCR, offline): what happens to the file, step by step, in plain words,
  and its limits. E.g. "Make it smaller" re-encodes large images as JPEG at a chosen quality and
  resolution and keeps one copy of repeated fonts and images; text and vector drawings stay as
  they are. Also from 2026-12-09: a password and encryption are the same thing in PDF, and an
  owner-only password just stores flags; page size is separate from scan resolution (why "fit to
  A4" doesn't touch DPI); why "Sign with Adobe" and similar services upload the file; why we
  don't convert Word files. Answers in `docs/research.md` (research batch 2).

### Last: review, identity and design (D7)

- **X3 Fresh-eyes review · P2 · Later** — when everything but the design is done: look at the
  site as a first-time visitor and as a sceptical IT person, on desktop and phone. What's
  unclear, missing or too much? Findings become items before X1.
- **T3 Name and descriptions · P2** — once the features are complete: name proposals with
  reasons (available domain, no trademark clash, R1), the site description, meta description,
  and the short copy for the manifest and app stores. Feeds T1.
- **T1 Site name and logo · P2** — then update the header, title template, manifest, OG image
  and favicon.
- **X1 Redesign · P2** — visual identity (name, logo, type, colour), layout for several tools
  and content pages, empty states, motion. Starts from the maintainer's brief.
- **Q5 Visual regression · P3 · Depends X1** — Playwright `toHaveScreenshot` for the empty, list,
  error and done states, Chromium only (light theme only, X2). Baselines generated in CI (Linux
  fonts) and uploaded as an artifact; update them in the PR.
- **T2 Browser support · P3** — feature-detect `Worker`, module workers, `OffscreenCanvas` and
  `createImageBitmap`. If something is missing, show "This browser is too old for this tool. Try
  a current version of Chrome, Firefox, Safari or Edge." State support on the FAQ.
- **B6 Polish version · P3 · Depends D7, content pages** — `/pl/` routes with Astro i18n,
  strings in dictionaries, a Polish copy skill (port `polish-copy` from the tinctures repo).
