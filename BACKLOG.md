# Backlog

Work still to do, top to bottom. Decisions in force: [docs/decisions.md](docs/decisions.md);
what the site doesn’t do: `src/pages/not-supported.astro`.

## Rules

- **Status**: `Ready` (approved, work it without asking, D1), `Maintainer` (only the maintainer
  can do it), `Proposed` (becomes `Ready` when the maintainer picks it).
- **Priority**: P1 needed for trust, P2 makes it complete, P3 nice to have.
- **Done** means: unit tests for pure code, an E2E test per new flow, CI green, budgets kept, the
  preview checked by script, production checked, and the item deleted here in the same PR.
  Findings become new items.
- Bigger than written? Split it here first.

## Waiting on the maintainer or a date

- **Q12 Turn on GitHub security features · P1 · Maintainer** — the agent can't change repository
  settings. Settings → Advanced Security: Dependabot alerts and security updates, secret
  scanning with push protection, and Private vulnerability reporting (`security.txt` and
  `SECURITY.md` send reports there).
- **S7 Renew security.txt · P3 · 2027-11-11** — set `Expires` in
  `public/.well-known/security.txt` one year ahead; `e2e/security-txt.spec.ts` fails 30 days
  before it runs out.

## Ready

In this order. The maintainer approved merging each once CI and the preview pass (D1).

- **F42 Insert blank pages · P2 · Ready** — the word `blank` in a file's page order (`1-3, blank,
  4-`) adds a blank page sized like the page before it (the file's first page when it leads).
  Works for a blank page between files too: put it at the end of one file's order. The page
  order hint names it.
- **F45 Accessibility tags · P2 · Ready** — today every output drops the tag tree
  (`/StructTreeRoot`), `/MarkInfo` and the language (`/Lang`), so a tagged source comes out
  untagged, and neither the file report nor the corpus check notices. One PR per step, smallest
  first: report "Tagged: yes/no" on the file card and in the result check; keep `/Lang` and
  `/MarkInfo`; keep the tag tree when the output is one source's pages in order; merge tag
  trees across files (remapping `/ParentTree` and `/StructParents`, the large part), checked
  with pdf.js's structure tree on corpus files. No PDF/UA claim either way (see
  `/not-supported/`).
- **F41 Margins · P3 · Ready** — an output option: add a white margin to every page, in mm, all
  sides or each side. The page keeps its size and the content shrinks to fit (maintainer). Also
  trim a margin (the crop box); the hint says the trimmed content stays in the file.
- **F44 Compare PDFs · P3 · Ready** — a fourth output mode, "Compare", on the tool page
  (maintainer): any number of files, each compared with the first. It switches the list to the
  table, files as rows, and adds the columns "Text vs. first file" (same, or the pages that
  differ) and "Looks vs. first file" (pages drawn by pdf.js, compared pixel by pixel). The
  button saves a PDF report: each differing page next to the first file's, changes marked in
  red.
- **F43 Duplicate a file card · P3 · Ready** — adding the same file twice already works and each
  card keeps its own page order (pages 1–3 of A, then B, then 4–6 of A). A "Duplicate" button
  copies the card and its settings without the file picker.
- **F46 Save as text · P3 · Ready** — a fifth output mode: one `.txt` per output, pages
  separated by a form feed. Lines rebuilt from pdf.js text positions, with spaces for gaps and
  columns and blank lines for paragraph gaps (PDFs store no tabs). Pages read by OCR use its
  text, line by line. Pages with no text and OCR off: the status names them and suggests OCR.
- **F47 More OCR languages, kept offline on request · P3 · Ready** — add German, French and
  Spanish to English and Polish, each downloaded on first use (D5). The language list shows
  which are on this device and the size of the rest; "Keep for offline use" downloads one or
  all. The installed app downloads English and the browser's language in the background.
  Offline with a missing language: a message saying it needs the internet once, not an error
  (maintainer).

## Last: review, identity and design

- **D7 Name, logo and redesign brief** — the maintainer’s input. Needed before T1, T3 and X1.
- **X3 Fresh-eyes review · P2** — once only design is left: the site as a first-time visitor and
  as a sceptical IT person, desktop and phone. Findings become items before X1.
- **T3 Name and descriptions · P2** — name proposals with reasons (free domain, no trademark
  clash), site and meta descriptions, manifest copy. Feeds T1.
- **T1 Site name and logo · P2** — header, title template, manifest, OG image, favicon.
- **X1 Redesign · P2** — visual identity, layout for several tools and content pages, empty
  states, motion. Starts from the maintainer’s brief.
- **T5 One worker-messaging helper · P3** — with the UI/UX phase (maintainer). A
  `@lib/worker-rpc` module: the client (request ids, pending calls, abort, crash) and the
  worker's message loop once; the start-up message, error type and transferred buffers are
  options. Then drop its entries from `scripts/tidy-accepted.json`.
- **Q5 Visual regression · P3 · after X1** — `toHaveScreenshot` for the empty, list, error and
  done states, Chromium only; baselines generated in CI.
