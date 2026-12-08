# Backlog

Work still to do, specified well enough to be picked up and finished without further questions.
Research results and past decisions live in [docs/research.md](docs/research.md). Visitor-facing
text in any item follows the `english-copy` skill.

## How to use this file

- **Status**: `Ready` (spec complete, can start), `Decision` (waits for an answer from the
  maintainer), `Later` (deliberately parked).
- **Priority**: **P1** needed for a site people can trust, **P2** makes it complete and polished,
  **P3** nice to have.
- **Research items** (`R…`) end with their findings in `docs/research.md` and new items here (or
  changes to existing ones); anything that needs a choice from the maintainer becomes a
  `Decision`.
- **Order**: follow [Execution order](#execution-order). An item may start only when everything
  in its `Depends` line is merged.
- **Definition of done** (every item): unit tests for pure code, an E2E test for each new user
  flow, `npm run verify` and E2E green, bundle budgets kept (or raised as the item says, with the
  reason in the PR), the deploy preview checked with a script (flow works, no console errors
  apart from Netlify's preview toolbar, no requests leaving the origin), production checked after
  merge. **Delete the item from this file in the same PR**; add new findings as new items.
- When an item turns out bigger than written, split it here first, then continue.

## Open decisions

- **D6 Content pages as separate routes** — accepted, but parked: everything stays on the one
  page until the features are complete. Affects B1, B2, B4, C1–C9.
- **D7 Name, logo and redesign brief** — at the very end, after the features (decided
  2026-12-08). Until then keep "PDF Tools". Needed before T1, T3 and X1.

## Execution order

Fixes first, then features, then research that feeds later work.

1. **Fixes**: Q8, X3, X2, X4.
2. **Information on the card**: F18, F20, F19.
3. **CI**: Q7.
4. **Features**: F17, F16.
5. **Research**: R1, R2, R3 (the competitor table may add features; they go here first).
6. **Checks**: Q6.
7. **Later** (after the features, with the UI/UX cleanup): F15, C9, B1, C1–C8, B2, B4, S6; then
   R4 (end of the process), T1, T3, X1 (D7), Q5, B6, T2.

---

## Fixes

### Q8 Files with an empty user password · P1 · Ready

- Bug: a PDF encrypted with an empty user password and a separate owner password opens in every
  viewer without asking, but we show "Password-protected" and ask for one. Bank statements
  (ING) are made like this to forbid editing. Reproduced with `@cantoo/pdf-lib`:
  `encrypt({ userPassword: '', ownerPassword: 'x' })` → our load fails with `encrypted`.
- In `src/lib/pdf/load.ts`, on `EncryptedPDFError` without a password, try once more with
  `password: ''`; only if that fails report `encrypted`. Same for render (pdf.js already opens
  them; check) and OCR text layer paths.
- Card notice (info): "Opened without a password: it only limits editing or printing. The
  merged file won’t have these limits." (copy via the skill).
- Tests: unit (load, inspect, merge of such a file), E2E (card shows pages, no password row,
  merge works). Verify with the maintainer's ING file if they send it again.

### X3 Keep the page from jumping when a scrollbar appears · P2 · Ready

- `scrollbar-gutter: stable` on `html` in `global.css`, so adding the first files (which makes
  the page scroll) doesn't shift the layout sideways on systems with classic scrollbars.
- E2E: with forced classic scrollbars this can't be emulated reliably; check that the rule is in
  the built CSS and that the empty page has no horizontal overflow at 320 px.

### X2 Light theme only · P2 · Ready

- Decided 2026-12-08: one light theme. Remove every `dark:` class, `color-scheme: light dark`
  → `light`, and the dark-mode notes in `CLAUDE.md` (Conventions, Styling).
- Check: the page looks the same with `prefers-color-scheme: dark` emulated as with light.
  CSS budget should drop.

### X4 Thumbnails don't move the card · P2 · Ready

- The card thumbnail is drawn at a default 3:4 box and then takes the page's shape, which moves
  the card text by a few pixels. Set the canvas's aspect ratio from the first page's size
  (known from inspect, before drawing), so drawing doesn't change the layout.
- E2E: the card's height and the name's position don't change between "checked" and
  "thumbnail drawn" for a landscape and a portrait file.

## Information on the card

### F18 Say what's interactive in a file · P2 · Ready

- Today the card warns about scripts, links that open programs or send data, and attached files
  (all removed). Add what is kept, so people know the file isn't just pages: fillable form
  fields (count), web links (count), bookmarks. Detect in `detectFeatures` (`@lib/pdf`), with
  counts.
- Shown as one fact row "Interactive" (e.g. "12 form fields, 3 links, bookmarks") or "None".
  Removals stay as notices.
- Tests: unit for counts (form, `/URI` links, outline), E2E for the fact row.

### F20 Explain "Other" in the size bar · P2 · Ready

- Today "Other" is whatever isn't images, fonts or page content: the file's structure (object
  and cross-reference tables, page tree), metadata (XMP), annotations and form fields, bookmarks,
  colour profiles, attachments, and the unused space left by edits.
- Split the biggest known parts out of "Other" where they are easy to measure: **Attachments**
  (embedded file streams), **Metadata** (XMP streams). Rename the rest "Structure & other".
  Add a short hint under the bar that says what that covers.
- Tests: unit for the new parts (sums still equal the file size).

### F19 Size of the result · P2 · Ready · Default chosen, confirm

- After merging or splitting: the done message says the size, e.g. "merged.pdf (2.4 MB) is in
  your downloads." Exact and cheap.
- Before merging: an estimate next to the summary, "About 12 MB", from the chosen pages' share
  of each file's size (pages × file size / page count, summed). Hidden when "Make it smaller" is
  on (we can't predict the result). _Default chosen; the maintainer may prefer only the exact
  size after._
- Tests: unit for the estimate (state selector), E2E for the done message.

## CI

### Q7 Faster CI · P2 · Ready

- Now: 5 parallel jobs per push (verify; E2E in Chromium, Firefox, WebKit; Lighthouse), about
  1.5–2 min wall time. Each job runs `npm ci` and its own build; installing Chromium with system
  packages takes about 50 s. The repository is public, so GitHub-hosted runner minutes are free;
  the gain is time to green, not money.
- Changes:
  - `concurrency` with `cancel-in-progress` per branch, so a new push stops the old run.
  - Skip E2E and Lighthouse when only Markdown or `docs/` changed (`paths-ignore` on those jobs
    via a small "changes" job, because the workflow also runs `verify`).
  - Build once in `verify` and pass `dist/` to the other jobs as an artifact
    (`actions/upload-artifact` / `download-artifact`, pinned by SHA like the other actions).
  - Cache Playwright browsers (`~/.cache/ms-playwright`, key: Playwright version + browser);
    still run `install-deps` for system packages.
- Report the before/after times in the PR.

## Features

### F17 Install button · P2 · Ready

- Show that the whole tool runs in the browser and works offline: a small "Install" button
  (header or footer) when the browser offers installation (`beforeinstallprompt`, Chromium
  browsers). It calls `prompt()` and hides after install (`appinstalled`) or when already
  running installed (`display-mode: standalone`).
- Safari (macOS and iOS) and Firefox have no install event: show a one-line hint instead only on
  iOS/iPadOS Safari ("Share → Add to Home Screen"); elsewhere nothing.
- Next to it, the existing "Works offline" line stays.
- E2E: the event can be dispatched in a test; check the button appears and calls `prompt`.

### F16 Table view · P2 · Ready

- A switch above the list: "Cards" / "Table". The table has one row per file; the name and the
  text excerpt stay together in the first column, every other fact (pages, page size, file
  size, file saved, title, author, made with, format, created, modified, size parts,
  interactive) gets its own column. The row keeps the order controls and remove button; pages,
  split and OCR options stay on the cards view (the table links "Edit" back to the card).
- On narrow screens the table scrolls sideways inside its own box (the page itself doesn't).
- The choice isn't saved between visits (no storage).
- Tests: state (view mode), E2E (switch, columns present, reorder from the table, keyboard).

## Research

### R1 Licences, patents and trademarks around PDF · P1 · Ready

- Is anything we do restricted by Adobe or others? Check and source: ISO 32000 (free access to
  ISO 32000-2 via the PDF Association), Adobe's royalty-free patent licence for PDF, the "PDF"
  and "Acrobat" trademarks (how we may name things), the licences of every runtime dependency and
  bundled asset (pdf-lib fork, pdf.js and its standard fonts, tesseract.js and language data,
  OCR engine builds), and whether removing an owner password (Q8) raises any issue.
- Output: findings in `docs/research.md`, fixes as new items (e.g. attribution in C7).

### R2 Safe for companies · P2 · Ready

- What would an IT or security team need before allowing staff to use the site? Research and
  propose: a one-page "for IT" summary (data flow, CSP, no storage, offline), a self-hosting
  option (a release ZIP of `dist/` with its headers, or a container), versioned releases with
  checksums, an SBOM (CycloneDX from the lockfile), provenance (GitHub artifact attestations),
  how to verify the deployed files match a release, and how browser policies or a proxy can pin
  the site.
- Output: findings in `docs/research.md` and new items.

### R3 Competitors and browser abilities · P2 · Ready

- Compare: Adobe Acrobat online tools, other free web tools (iLovePDF, Smallpdf, PDF24,
  Sejda, Stirling-PDF), desktop editors (Acrobat, PDF-XChange, macOS Preview), and what browsers
  do on their own today (built-in viewers, print to PDF, form filling).
- Columns: features, where files are processed, limits, price, privacy terms, offline.
- Output: a comparison table as a private page for the maintainer (not on the site), and a
  shortlist of features worth adding, each as a proposed item for the maintainer to pick.

### R4 Check what our dependencies put into files · P2 · Later (end of the process)

- npm supply-chain attacks are common. Two layers:
  1. **Output check**: a test suite that merges, splits, shrinks and OCRs generated files and
     inspects the result for anything we didn't ask for: JavaScript or other actions, new
     annotations or links, embedded files, unexpected text drawn on pages ("footnotes",
     watermarks), metadata we didn't set, requests made while working (the E2E guard already
     fails on these).
  2. **Dependency hygiene**: `npm audit signatures` in CI, `--ignore-scripts` installs where
     possible, review of new transitive packages on Dependabot PRs, the lockfile as the source
     of truth, and the CSP as the runtime guard.
- Research first which tools fit (e.g. lockfile-lint, Socket, OSV-Scanner), then items.

## Checks

### Q6 Security header scanners · P2 · Ready

- Run Mozilla Observatory and securityheaders.com against https://pdf.jakub.page (approved by
  the maintainer on 2026-12-08), fix what they flag where it doesn't conflict with the design
  (e.g. HSTS preload needs its own decision), record the grades in `docs/research.md`.

---

## Later

### Features

- **F15 Drag page tiles into order · P3** — left out of F5: "Keep the order I type" allows
  repeats, so one tile can't stand for one position in the result. Needs a design where the grid
  shows the output sequence (one tile per copy) next to the source pages. Then `bindSortable` on
  that sequence.

### Site basics

- **B1 Navigation and footer links · P1** — header: site name (home link) plus "About" and
  "Privacy". Footer: Privacy, About, FAQ, Tips, Licences, Source code. The active page gets
  `aria-current="page"`. On mobile the links wrap; no hamburger menu.
- **B2 404 page · P1 · Depends B1** — `src/pages/404.astro` in the same layout: one short line
  ("There’s nothing at this address.") and a link to the home page.
- **B4 SEO · P2 · Depends B1** — `@astrojs/sitemap`, a canonical link, unique titles and
  descriptions per page, a `WebApplication` JSON-LD block (data, not executed, so the CSP allows
  it), an Open Graph image (1200×630 PNG rendered from an SVG by a script and committed).
- **B6 Polish version · P3 · Depends D7, content pages** — `/pl/` routes with Astro i18n,
  strings in dictionaries, a Polish copy skill (port `polish-copy` from the tinctures repo).
- **S6 `/.well-known/security.txt` · P2 · Depends B1** — `Contact:` pointing at the repo's GitHub
  security advisories page, `Expires:` one year ahead, `Preferred-Languages: en, pl`,
  `Canonical:`. Add an item to renew `Expires`.

### Content pages (D6)

All copy goes through the `english-copy` skill. Each page uses `BaseLayout`, has its own title
and description, and is linked from B1. Facts need sources linked inline.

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
- **C7 Licences · P2** — generated at build from the runtime dependencies' `package.json` and
  licence files by `scripts/licenses.mjs`; plus the site's own MIT licence and R1's findings.
- **C8 Changelog · P3** — a hand-kept `CHANGELOG.md` rendered on `/changelog`.
- **C9 How each feature works · P2** — one section per feature (merge, split, pages, rotate,
  passwords, make smaller, OCR, offline): what happens to the file, step by step, in plain words,
  and its limits. E.g. "Make it smaller" re-encodes large images as JPEG at a chosen quality and
  resolution and keeps one copy of repeated fonts and images; text and vector drawings stay as
  they are.

### Identity and design (D7, at the end)

- **T1 Site name and logo · P2** — then update the header, title template, manifest, OG image
  and favicon.
- **T3 Name and descriptions · P2** — once the features are complete: name proposals with
  reasons (available domain, no trademark clash, R1), the site description, meta description,
  and the short copy for the manifest and app stores. Feeds T1.
- **X1 Redesign · P2** — visual identity (name, logo, type, colour), layout for several tools
  and content pages, empty states, motion. Starts from the maintainer's brief.
- **Q5 Visual regression · P3 · Depends X1** — Playwright `toHaveScreenshot` for the empty, list,
  error and done states, Chromium only (light theme only, X2). Baselines generated in CI (Linux
  fonts) and uploaded as an artifact; update them in the PR.
- **T2 Browser support · P3** — feature-detect `Worker`, module workers, `OffscreenCanvas` and
  `createImageBitmap`. If something is missing, show "This browser is too old for this tool. Try
  a current version of Chrome, Firefox, Safari or Edge." State support on the FAQ.
