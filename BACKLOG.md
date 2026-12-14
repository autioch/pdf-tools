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

## Last: review, identity and design

- **X4 Redesign specification · P2 · Ready** — a new file in `docs/`: what the tool does,
  written so a designer starts from a clean sheet (D36). Covers the jobs, what goes in and what
  comes out, every option with its values and default, whether it applies to one file or to the
  whole result and which jobs use it, limits, warnings and errors, what happens without asking
  (safety steps), states (empty, working, done, failed, offline), the content pages by purpose
  (help, trust, background) and the people from [docs/fresh-eyes-review.md](docs/fresh-eyes-review.md).
  Never how the page looks or is arranged now: no layout, order on screen, control types,
  labels, wording or screenshots; options get working names only. Sources: `public/llms.txt`,
  `/not-supported/`, [docs/decisions.md](docs/decisions.md), the code. The file is deleted when
  X1 merges; `llms.txt` and the tests stay the specification.
- **D7 Name, logo and redesign brief** — the maintainer’s input; D25 and D26 are set. Needed
  before T1, T3 and X1; X4 is its input.
- **T3 Name and descriptions · P2** — name proposals with reasons (free domain, no trademark
  clash), site and meta descriptions, manifest copy. Feeds T1.
- **T1 Site name and logo · P2** — header, title template, manifest, OG image, favicon; the
  GitHub repository's description if the name belongs in it (T6).
- **X1 Redesign · P2** — visual identity, layout for several tools and content pages, empty
  states, motion. Starts from the maintainer’s brief and the structural findings in
  [docs/fresh-eyes-review.md](docs/fresh-eyes-review.md): the job first, rare options folded,
  per-file apart from whole-result options, one list layout, the button in reach. Budget: the
  main thread is one 23.6 KB chunk loaded on every visit, about three quarters of it
  `features/merge` (`view.ts` alone about 7.7 KB), which the empty page doesn’t use. Loading it
  with the first file, when the workers load anyway, leaves the empty page a few KB and frees
  room for the action bar and folding; the plan sets the two budgets.
- **T5 One worker-messaging helper · P3** — with the UI/UX phase (maintainer). A
  `@lib/worker-rpc` module: the client (request ids, pending calls, abort, crash) and the
  worker's message loop once; the start-up message, error type and transferred buffers are
  options. Then drop its entries from `scripts/tidy-accepted.json`.
- **Q13 Screen-reader pass · P2 · after X1** — NVDA with Firefox and VoiceOver with Safari on
  iOS through the main flows; findings become items.
- **D30 Launch · P2 · Maintainer · last** — one announcement once X1 and the P1 items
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
