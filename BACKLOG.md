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

- **B5 Compare results out of sight · P1 · Ready** — in "Compare with the first file" the list
  switches to the table, whose results columns start right of the visible box (3,760 px wide in
  734 px); nothing shows they are there. Show them without sideways scrolling, desktop and phone
  ([docs/fresh-eyes-review.md](docs/fresh-eyes-review.md)).
- **B6 "100%" in the header badge · P2 · Ready** — D21 rules out "100%"; say the fact instead.
- **B7 pdf.js console warning · P3 · Ready** — the first file logs "Setting up fake worker." from
  the render worker; expected, but it reads like a fault to anyone checking the console. Stop it
  without hiding real warnings.
- **S13 Show which code is running · P2 · Proposed** — the deployed commit (Netlify's
  `COMMIT_REF` at build time) on About or in the footer, linked to it on GitHub, so a sceptic can
  match what runs to the source.
- **Q18 Search Console · P3 · Maintainer** — verify `pdf.jakub.page` in Google Search Console
  with a DNS TXT record (D29); no code on the site.
- **Q15 OpenSSF Scorecard · P3 · Proposed** — workflow and README badge; the action needs adding
  to the allowed actions (maintainer).

## Last: review, identity and design

- **D7 Name, logo and redesign brief** — the maintainer’s input; D25 and D26 are set. Needed
  before T1, T3 and X1.
- **T3 Name and descriptions · P2** — name proposals with reasons (free domain, no trademark
  clash), site and meta descriptions, manifest copy. Feeds T1.
- **T1 Site name and logo · P2** — header, title template, manifest, OG image, favicon; the
  GitHub repository's description, homepage and topics.
- **X1 Redesign · P2** — visual identity, layout for several tools and content pages, empty
  states, motion. Starts from the maintainer’s brief and the structural findings in
  [docs/fresh-eyes-review.md](docs/fresh-eyes-review.md): the job first, rare options folded,
  per-file apart from whole-result options, one list layout, the button in reach.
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
