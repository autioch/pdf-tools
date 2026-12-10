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

- **Q12 Turn on GitHub security features · P1 · Maintainer** — the agent can't change repository
  settings. Settings → Advanced Security (or "Code security"): Dependabot alerts on, Dependabot
  security updates on, Secret Protection (secret scanning) on with push protection. Free for a
  public repository.

### Now (continued): approved 2026-12-10, in this order

- **F30 Flatten forms and notes · P3 · Ready** — output option "Flatten forms and notes": field
  values and annotations (except links) become part of the page, so they can't be changed and
  print the same everywhere. Fields without an appearance get one generated first; annotations
  are drawn from their appearance streams, then removed. Tests: unit and corpus (fields gone,
  page renders the same within tolerance), E2E.
- **F26 Remove blank pages · P3 · Ready** — after thumbnails, the renderer checks each page of
  files up to 200 pages at low resolution; a page whose ink covers under 0.5% of its area counts
  as blank. The card says "Pages 3 and 7 look blank." with a button "Leave them out", which sets
  the page selection to exclude them; nothing changes without the click. Tests: unit (the ink
  measure), E2E (a file with a blank page, button updates the selection).

### Then: approved 2026-12-10 (second batch), after F26, in this order

- **F37 Keep diagrams sharp when shrinking · P2 · Ready** (D19, R4) — under "Make it smaller", a
  checkbox "Keep diagrams and screenshots sharp", on by default. With it on, an image that
  qualifies for shrinking and has at most 256 distinct colors (counted on the decoded samples,
  stopping at 257) is scaled down to the target dpi and stored as Flate, not JPEG; photos still
  become JPEG. The 10% saving rule still applies. Off: today's behavior. Tests: unit (a flat
  two-color image stays Flate and loses no pixels; a noisy one becomes JPEG), corpus (pages look
  the same within tolerance), E2E (the option is saved in the output).
- **T4 Merge without holding every file at once · P2 · Ready** (D20) — the worker protocol gets
  a merge session: `mergeStart` (options), `mergeAdd` (one source, transferred), `mergeFinish`
  (returns the result). The controller reads and sends one file at a time, and the worker drops
  each source's bytes and document after copying its pages (structure info kept as plain data,
  not document references). Cancel ends the session. Peak memory goes from about
  `2 × sum of inputs + output` to about `largest input + output`. Tests: unit (the session gives
  the same output as `mergePdfs`), a Node test that merges large generated files and checks
  `process.memoryUsage().arrayBuffers` stays under a bound, E2E (existing merge flows).
- **C10 Privacy line under the heading · P1 · Ready** (D21) — one sentence under the h1 with only
  what the code guarantees, through the `english-copy` skill, e.g. "Your files stay on your
  device: nothing is uploaded, there are no ads or sign-up, and it works offline." Small change:
  can go before F30.

### Later: proposed features (not chosen yet)

- **F25 Pages as images · P3 · Proposed** — export chosen pages as JPEG/PNG in a ZIP (pdf.js
  renders, our ZIP writer packs).
- **F28 Signature or stamp image · P2 · Proposed** — place a PNG on a page (click, drag, resize,
  keyboard presets). Not a digital signature, and the copy must say so. Needs a placement UI.
- **F29 Text watermark · P3 · Proposed**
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

### Next: site basics and content pages (D6, Ready since 2026-12-10)

Order: B1, B2, S6, B4, C1 with C3, C2, C6, C4, C5, C9, C8. Plain markup in the current style;
the design comes with X1. All copy goes through the `english-copy` skill. Each page uses `BaseLayout`, has its own title
and description, and is linked from B1. Facts need sources linked inline.

- **B1 Navigation and footer links · P1 · Ready** — header: site name (home link) plus "About" and
  "Privacy". Footer: Privacy, About, FAQ, Tips, Licences, Source code. The active page gets
  `aria-current="page"`. On mobile the links wrap; no hamburger menu.
- **B2 404 page · P1 · Ready · Depends B1** — `src/pages/404.astro` in the same layout: one short line
  ("There’s nothing at this address.") and a link to the home page.
- **B4 SEO · P2 · Ready · Depends B1** — `@astrojs/sitemap`, a canonical link, unique titles and
  descriptions per page, a `WebApplication` JSON-LD block (data, not executed, so the CSP allows
  it), an Open Graph image (1200×630 PNG rendered from an SVG by a script and committed).
- **S6 `/.well-known/security.txt` · P2 · Ready · Depends B1** — `Contact:` pointing at the repo's GitHub
  security advisories page, `Expires:` one year ahead, `Preferred-Languages: en, pl`,
  `Canonical:`. Add an item to renew `Expires`.
- **C1 Privacy · P1 · Ready** — what happens to files (read in the browser, processed in a worker, never
  sent; the CSP `connect-src 'self'` enforces it); what Netlify logs (IP, user agent, URL, time;
  no file contents); no cookies or analytics; what the offline cache stores; a "Last updated"
  date.
- **C2 About · P1 · Ready** — who makes it, why (distrust of upload sites), how it works in plain words,
  what it doesn't do (no cloud, no accounts), MIT licence.
- **C3 Check it yourself · P1 · Ready** (a section on Privacy) — DevTools Network tab steps for Chrome,
  Firefox and Safari; load the page, go offline, merge; the source code link.
- **C4 Tips · P2 · Ready** — remove a password you know, shrink a PDF, scan to PDF on a phone, merge on a
  phone. A note that we don't help with passwords you don't own.
- **C5 PDF facts · P2 · Ready** — history (Adobe 1993, ISO 32000-1:2008, ISO 32000-2:2020), what's inside
  a PDF, why PDFs can run scripts, PDF/A. Sources: ISO, Adobe, PDF Association.
- **C6 FAQ · P2 · Ready** — Is it free? Limits? Password-protected files? Offline? Which browsers
  (E2E runs in Chromium, Firefox and WebKit)?
- **C8 Changelog · P3 · Ready** — a hand-kept `CHANGELOG.md` rendered on `/changelog`.
- **C9 How each feature works · P2 · Ready** — collects every question the maintainer asks about how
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
- **B6 Polish version · P3 · Depends D7, content pages** — `/pl/` routes with Astro i18n,
  strings in dictionaries, a Polish copy skill (port `polish-copy` from the tinctures repo).
