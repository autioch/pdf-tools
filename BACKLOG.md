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

## Last: the second version and launch

The new interface is built on its own branch while `main` takes only fixes (D37), to the layout
and look in [docs/v2-design.md](docs/v2-design.md) (D38).

- **X10 Branch and preview · P2 · Maintainer, then agent** — the maintainer allows
  the branch `v2` and turns on Netlify branch deploys for it, so it has a lasting preview
  address; the agent creates it from `main`.
- **X1 Build the second version · P2 · after X10** — split into items here before any code,
  each one PR into `v2`: the page shell and colour tokens, header and footer, result settings,
  adding files, the file line, a file's details, content pages. With it:
  visitor text out of the pure modules (`describe`, `estimate`, `pages`, `split`, `text-file`,
  `intake`, the save failures return data, the interface words it); E2E specs written fresh
  with one helper per area (add files, choose a result, save, read the download). Budget: the
  main thread is one chunk loaded on every visit, about three quarters of it `features/merge`,
  which the empty page doesn’t use. Loading it with the first file, when the workers load
  anyway, leaves the empty page a few KB; the plan sets the two budgets.
- **X8 Logo · P2** — the logo in [docs/v2-design.md](docs/v2-design.md) as SVG; then the icons
  and `og-image.png` rendered from it.
- **X7 Test with people · P2 · Maintainer, agent prepares · on the `v2` preview** — 3–5 people,
  one of them on a phone: merge three files, make a file small enough to email, turn phone
  photos into a PDF, keep some pages. The agent writes the tasks and what to watch for;
  findings become items.
- **T1 Logo on the site · P2 · after X8** — header, manifest, OG image and favicon in `v2`; the
  site and meta descriptions read again.
- **X11 Replace the first version · P2 · Maintainer decides · after X1, X7, T1** — merge `v2`
  into `main`, delete what only the first version used, and say so in the changelog. Whether it
  waits for X13 (comparing files) is the maintainer's call: without it, the site loses
  "Compare" until X13 lands.
- **X12 Table view in v2 · P3 · after X11** — files as a table with a column per fact, as the
  first version offers.
- **X13 Comparing files in v2 · P2 · after X1** — the "Compare" result and its table of
  differences, under the file list while it is chosen.
- **T5 One worker-messaging helper · P3** — with X1 (maintainer). A
  `@lib/worker-rpc` module: the client (request ids, pending calls, abort, crash) and the
  worker's message loop once; the start-up message, error type and transferred buffers are
  options. Then drop its entries from `scripts/tidy-accepted.json`.
- **C1 Copy pass · P2 · after X1** — every page's copy read again with the `english-copy`
  skill against the new structure; each job findable by its own name if the maintainer wants it;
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
