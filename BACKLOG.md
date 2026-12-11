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
  Affects C2, C4–C9.
- **D7 Name, logo and redesign brief**: at the very end. Until then keep "PDF Tools". Needed
  before T1, T3 and X1.

## Items

### Now: Ready, in this order

- **Q12 Turn on GitHub security features · P1 · Maintainer** — the agent can't change repository
  settings. Settings → Advanced Security (or "Code security"): Dependabot alerts on, Dependabot
  security updates on, Secret Protection (secret scanning) on with push protection. Free for a
  public repository. Also turn on Private vulnerability reporting (Security → Advisories, or
  Settings → Advanced Security): `/.well-known/security.txt` and `SECURITY.md` send reports to
  its "Report a vulnerability" page.
- **S7 Renew security.txt · P3 · Waiting until 2027-11-11** — set `Expires` in
  `public/.well-known/security.txt` one year ahead. `e2e/security-txt.spec.ts` fails from
  30 days before it runs out.

### Later: proposed features (not chosen yet)

- **F25 Pages as images · P3 · Proposed** — export chosen pages as JPEG/PNG in a ZIP (pdf.js
  renders, our ZIP writer packs).
- **F28 Signature or stamp image · P2 · Proposed** — place a PNG on a page (click, drag, resize,
  keyboard presets). Not a digital signature, and the copy must say so. Needs a placement UI.
- **F29 Text watermark · P3 · Proposed**
- **F31 Split by size or by bookmarks · P3 · Proposed**
- **F32 Redact · P3 · Proposed** — real removal of text and images; easy to get wrong, needs
  careful tests (PDFium WASM is a candidate engine).
- **F38 Show each file’s page size · P3 · Proposed** — from the maintainer’s test (2026-12-11):
  both files were 848 × 1168 pt, not A4, and the result kept that size. Keeping it is right
  (layout first), and the "Page size" option already resizes to A4 or Letter. But the card
  doesn’t say a file’s size, so it’s easy to miss. Show it in the file details ("848 × 1168 pt",
  or "A4" / "Letter" when it matches, "mixed sizes" when pages differ), so the visitor knows when
  the "Page size" option matters. UI change: plan first.
- **F39 Fast Web View (linearize) · P3 · Proposed** — from the same test: the result isn’t
  linearized. That only matters when a PDF is put on a web server and opened in a browser, which
  can then show page 1 before the whole file arrives. For a file saved, mailed or printed it
  makes no difference, and any later edit that appends to the file undoes it. pdf-lib can’t
  write it; qpdf WASM (`--linearize`, 443 KB, see `docs/research.md`) can, loaded only when
  asked. Proposal: an opt-in "Optimize for web viewing" output option, off by default. Low value
  for this site’s visitors, so after the content pages.
- **F15 Drag page tiles into order · P3 · Later** — left out of F5: "Keep the order I type" allows
  repeats, so one tile can't stand for one position in the result. Needs a design where the grid
  shows the output sequence (one tile per copy) next to the source pages. Then `bindSortable` on
  that sequence.
- **A2 WebMCP tools · P3 · Later** — offer "merge"/"split" to in-browser agents once the API
  leaves its origin trial (check mid-2027).
- **D14 Cryptographic signing (PAdES) · Later** — not now (2026-12-09); revisit when
  `@libpdf/core` is stable.

### Next: site basics and content pages (D6, Ready since 2026-12-10)

Order: C2, C6, C4, C5, C9, C8. Plain markup in the current style;
the design comes with X1. All copy goes through the `english-copy` skill. Each page uses `BaseLayout`, has its own title
and description, and adds itself to `SITE_LINKS` in `src/components/site-links.ts` (B1's
navigation): Privacy and About with `header: true`, all of them in the footer, in the order
Privacy, About, FAQ, Tips, then Licenses and Source code. Facts need sources linked inline.

- **C2 About · P1 · Ready** — who makes it, why (distrust of upload sites), how it works in plain words,
  what it doesn't do (no cloud, no accounts), MIT licence.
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
