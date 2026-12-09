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
- **D10 Files with owner-only passwords** (from R1, see `docs/research.md`). Today a file that
  opens without a password but limits printing, copying or editing is merged and the result has
  no limits. Options: (a) keep as is, with the notice; (b) keep the limits in the result: copy
  the file's permission flags and encrypt the output with a random owner password nobody sees
  (`@cantoo/pdf-lib` `encrypt()`), and say so in the notice; (c) like (b), with a checkbox "Remove
  the limits (only for files you have the right to change)". _Recommended: (b)._ It follows the
  file author's intent and removes the legal question; the bank statements still merge, only
  their printing/copying flags carry over. Merging files with different limits uses the
  strictest set.
- **D11 Releases and self-hosting** (from R2, see `docs/research.md`). Publish versioned
  releases (a ZIP of the built site with server config, `SHA256SUMS`, a CycloneDX SBOM and a
  GitHub provenance attestation), a script that checks the live site against a release, and a
  short "for IT" page. Items S7, S8, C10. _Recommended: yes, S7 and S8 after C7, C10 with the
  content pages._ Adds a release step to the maintainer's routine (tag a version now and then).

## Execution order

Research that feeds later work first.

1. **Research**: R3 (the competitor table may add features; they go here first).
2. **Checks**: Q6, then C7 (licence notices, raised to P1 by R1).
3. **Later** (after the features, with the UI/UX cleanup): F15, C9, B1, C1–C6, C8, B2, B4, S6; then
   R4 (end of the process), T1, T3, X1 (D7), Q5, B6, T2.

---

## Research

### R3 Competitors and browser abilities · P2 · Ready

- Compare: Adobe Acrobat online tools, other free web tools (iLovePDF, Smallpdf, PDF24,
  Sejda, Stirling-PDF), desktop editors (Acrobat, PDF-XChange, macOS Preview), and what browsers
  do on their own today (built-in viewers, print to PDF, form filling).
- Columns: features, where files are processed, limits, price, privacy terms, offline.
- Output: the comparison table on `pdf.jakub.page/research`: `noindex, nofollow`, no link from
  anywhere, left out of any sitemap; only the maintainer knows it. A static Astro page with no
  scripts. Plus a shortlist of features worth adding, each as a proposed item for the
  maintainer to pick.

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
  (HSTS preload: decided no), record the grades in `docs/research.md`.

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

- **S7 Releases with SBOM and provenance · P2 · Depends D11** — move build-only packages (astro,
  tailwind, vite plugins) to `devDependencies`; a `release.yml` workflow on `v*` tags: build, ZIP
  `dist/` plus the S8 config, `SHA256SUMS`, `npm sbom --sbom-format cyclonedx --omit dev`,
  `actions/attest-build-provenance` on the ZIP, attach all to a GitHub release.
  `scripts/verify-deploy.mjs <tag>` compares the live site with the release's `SHA256SUMS`.
  Builds are reproducible today (checked in R2); a CI test that builds twice and compares hashes
  keeps them so.
- **S8 Self-hosting config · P2 · Depends D11** — from `netlify.toml`, generate `nginx.conf` and a
  `Caddyfile` with the same headers (reuse the parser in `scripts/serve-dist.mjs`) and ship them
  in the release ZIP with a short `SELF-HOSTING.md`. An E2E run against nginx in CI proves the
  config (CSP, MIME types, the service worker). No container image unless asked.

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
- **C7 Licences · P1** (raised by R1: the minified bundles carry no licence notices, which MIT
  and Apache-2.0 require). Turn on Vite's `build.license` so each build writes every bundled
  dependency's licence to one file, serve it (e.g. `/licenses.txt`) and link it from the footer.
  Credit the files that aren't npm code: pdf.js standard fonts (Foxit, Liberation), image
  decoders (OpenJPEG, JBIG2, QCMS), Tesseract and Leptonica, and the `tessdata_best` language data
  (Apache-2.0, though npm says MIT). Plus the site's own MIT licence. A test checks the file lists
  every runtime dependency. Can go ahead of D6 as a plain text file.
- **C8 Changelog · P3** — a hand-kept `CHANGELOG.md` rendered on `/changelog`.
- **C9 How each feature works · P2** — collects every question the maintainer asks about how
  PDF and our features work, answered in plain words. So far: what "Other" in the size bar is
  (structure, metadata, annotations and forms, bookmarks, colour profiles, attachments, space
  left by edits; see F20); why some files have a password that only limits editing (bank
  statements; we open them without one). One section per feature (merge, split, pages, rotate,
  passwords, make smaller, OCR, offline): what happens to the file, step by step, in plain words,
  and its limits. E.g. "Make it smaller" re-encodes large images as JPEG at a chosen quality and
  resolution and keeps one copy of repeated fonts and images; text and vector drawings stay as
  they are.

- **C10 For IT · P2 · Depends D11** — one page for security teams: data flow, storage, network
  after load, hosting logs, headers, how to verify a release and the live site, how to allow
  the site with browser policies or a proxy, how to self-host. Draft facts in
  `docs/research.md` (R2).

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
