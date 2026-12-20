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

## Next: trust fixes and decisions

From [docs/audit.md](docs/audit.md) and [docs/strategy.md](docs/strategy.md).

- **T6 Repository description · P2 · Maintainer** — the GitHub settings the agent can’t change
  (the proxy refuses repository settings writes). Description: “Merge, split and shrink PDFs in
  your browser. Files never leave your device.” Website: `https://pdf.jakub.page`. Topics: pdf,
  privacy, offline, pwa, webassembly, ocr, client-side, astro, typescript. T1 revisits the
  description if the name goes into it.
- **Q18 Search Console · P3 · Maintainer** — verify `pdf.jakub.page` in Google Search Console
  with a DNS TXT record (D29); no code on the site.

## Code quality

Cleanups judged on the code alone, one small PR each.

- **R2 Visitor text out of pure modules · P3 · Ready** — `describe`, `estimate`, `pages`,
  `split`, `text-file`, `intake` and the save failures build English sentences next to the
  logic. They return data instead (codes and numbers), and one module per area turns that into
  text, so the logic is tested apart from the wording.
- **R3 E2E page objects · P3 · Ready** — the tool’s specs repeat the same locators and steps
  (add files, pick a result, save, read the download). One helper per area in `e2e/`, so a
  markup change is fixed in one place.

## Last: design, identity and launch

In this order: structure first, then the name, then how it looks, then building it.

- **X5 Structure concepts · P2 · Maintainer** — two grey, clickable concepts made from
  [docs/product-spec.md](docs/product-spec.md) alone (D36), in `autioch/pdf-tools-design` (layout
  open) and `autioch/pdf-tools-design-single-page` (one page, the maintainer's preference). Each
  holds the specification without decision numbers, a phase 1 brief and its `CLAUDE.md`. The
  maintainer starts one session per repository, with only that repository selected.
- **X6 Choose the concept · P2 · Maintainer · after X5** — pick one concept or a mix; answer
  the specification's open questions in [docs/decisions.md](docs/decisions.md), and a "yes" to a
  missing job becomes an item here. Then the agent rewrites what `CLAUDE.md` says about the
  product's shape and theme to match.
- **X7 Test with people · P2 · Maintainer, agent prepares · after X6** — 3–5 people, one of them
  on a phone, on the chosen prototype: merge three files, make a file small enough to email,
  turn phone photos into a PDF, keep some pages. The agent writes the tasks and what to watch
  for; findings become items.
- **T3 Name and descriptions · P2 · after X7** — name proposals with reasons (free domain, no
  trademark clash), site and meta descriptions, manifest copy. Feeds X8.
- **X8 Visual identity · P2 · after T3** — phase 2 in the chosen concept's repository: logo,
  colour, type, icons and motion on the chosen structure, from a brief with the maintainer's
  likes, dislikes and references. Fonts self-hosted and within the page budget.
- **T1 Site name and logo · P2 · after X8** — header, title template, manifest, OG image,
  favicon; the GitHub repository's description if the name belongs in it (T6).
- **X1 Redesign · P2 · after X8** — build the chosen concept with its visual identity. Split
  into items here before any code: the bundle split, tokens, the tool, the content pages,
  navigation, each one PR. Budget: the main thread is one 23.6 KB chunk loaded on every visit,
  about three quarters of it `features/merge` (`view.ts` alone about 7.7 KB), which the empty
  page doesn’t use. Loading it with the first file, when the workers load anyway, leaves the
  empty page a few KB; the plan sets the two budgets.
- **T5 One worker-messaging helper · P3** — with the UI/UX phase (maintainer). A
  `@lib/worker-rpc` module: the client (request ids, pending calls, abort, crash) and the
  worker's message loop once; the start-up message, error type and transferred buffers are
  options. Then drop its entries from `scripts/tidy-accepted.json`.
- **C1 Copy pass · P2 · after X1** — every page's copy read again with the `english-copy`
  skill against the new structure; each job findable by its own name if X6 says so;
  `public/llms.txt` and the specification in step.
- **L1 Launch kit · P2 · after C1** — screenshots, a short screen recording of a merge, the
  AlternativeTo text and a screenshot in the README, for D30.
- **Q13 Screen-reader pass · P2 · after X1** — NVDA with Firefox and VoiceOver with Safari on
  iOS through the main flows; findings become items.
- **D30 Launch · P2 · Maintainer · last** — one announcement once X1, C1, L1 and the P1 items
  are live ([docs/strategy.md](docs/strategy.md)).
- **F48 Donation link · P3 · Maintainer, then agent · after D30** — D27: the maintainer checks
  the tax on donations to a private person and picks the platform; then one plain link on About
  and in the README, and a line on the Privacy page about what the platform sees.
- **Q19 Usage report by consent · P3 · Proposed · after D30** — D29's exception: a box at
  saving, unticked, that sends only the options chosen (no file data), shows the exact payload
  first and says what is done with it. Needs a plan first: where it goes without a server
  (Netlify Forms keeps IP and user agent), consent and retention for the Privacy page, the copy.
- **Q5 Visual regression · P3 · after X1** — `toHaveScreenshot` for the empty, list, error and
  done states, Chromium only; baselines generated in CI.
