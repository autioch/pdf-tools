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

## Proposed

Each needs a plan approved in chat before work starts.

- **F42 Insert blank pages · P2 · Proposed** — a blank page between files or inside one file's
  page order, sized like the page before it. Open: a `blank` word in the page order (works today's
  way, no new UI) or an "Add a blank page" card (visible, draggable).
- **F45 Accessibility tags · P2 · Proposed** — today every output drops the tag tree
  (`/StructTreeRoot`), `/MarkInfo` and the language (`/Lang`), so a tagged source comes out
  untagged, and neither the file report nor the corpus check notices. Steps, smallest first:
  report "Tagged: yes/no" on the file card and in the result check; keep `/Lang` and
  `/MarkInfo`; keep the tag tree when the output is one source's pages in order; merge tag
  trees across files (remapping `/ParentTree` and `/StructParents`, the large part). No
  PDF/UA claim either way (see `/not-supported/`).
- **F41 Margins · P3 · Proposed** — add a white margin around every page (shrink the content or
  grow the page), or trim one by a set amount (the crop box; trimmed content stays in the
  file, which the hint must say). In mm, all sides or each side.
- **F44 Compare two PDFs · P3 · Proposed** — a separate route, `/compare/`: the text of each page
  side by side with changes marked, and a pixel overlay of the drawn pages for layout changes.
  Reuses pdf.js and the renderer; nothing on the tool page.
- **F43 Duplicate a file card · P3 · Proposed** — adding the same file twice already works and
  each card keeps its own page order (pages 1–3 of A, then B, then 4–6 of A). A "Duplicate"
  button would copy the card and its settings without the file picker.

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
