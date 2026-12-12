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

From [docs/audit.md](docs/audit.md) and [docs/strategy.md](docs/strategy.md). All need the
maintainer to pick them first.

- **S11 Account and hosting check · P1 · Maintainer** — two-factor authentication on GitHub,
  Netlify and the registrar; `jakub.page` auto-renews; Netlify: who can deploy, fork PR previews,
  no snippet injection or analytics (audit, Operations).
- **D25 Positioning · P1 · Maintainer** — what sets the site apart from BentoPDF and the upload
  sites. Feeds D26 and D7.
- **D26 Name and domain · P1 · Maintainer** — final before the launch: a domain change strands
  installed apps and offline caches. Feeds D7 and T3.
- **D27 Money, D28 Feedback, D29 Numbers, D31 Languages · P2 · Maintainer** — options and
  recommendations in [docs/strategy.md](docs/strategy.md). Answers go to `docs/decisions.md`.
- **S10 Privacy notice per GDPR art. 13 · P1 · Proposed** — controller and contact, purpose and
  legal basis of Netlify's logs, retention, US transfer basis, rights and UODO. Needs the contact
  address (D28) and the maintainer's check of Netlify's processing terms.
- **S12 Terms of use · P2 · Proposed** — a short page: free, no warranty for the output, the
  visitor's own files; the Polish law on electronic services (art. 8) likely requires it.
- **S8 Drop `blob:` from `worker-src` · P2 · Proposed** — nothing seems to need it; prove with
  the OCR, render and merge E2E specs in all three browsers.
- **Q14 Issue template · P2 · Proposed** — bug and idea forms that say not to attach private
  files and ask for a shareable sample.
- **Q16 Production header check · P2 · Proposed** — a scheduled workflow that fetches
  `pdf.jakub.page` and fails when its headers differ from `netlify.toml`.
- **Q17 Self-hosting guide · P3 · Proposed · after D25** — how to serve `dist/` on any static
  host with the headers from `netlify.toml` (nginx, Apache, Caddy); for organizations that host
  their own copy ([docs/competitors.md](docs/competitors.md)).
- **S9 Trusted Types · P3 · Proposed** — `require-trusted-types-for 'script'` in the CSP, if
  pdf.js and tesseract.js run under it.
- **Q15 OpenSSF Scorecard · P3 · Proposed** — workflow and README badge; the action needs adding
  to the allowed actions (maintainer).

## Last: review, identity and design

- **D7 Name, logo and redesign brief** — the maintainer’s input, after D25 and D26. Needed
  before T1, T3 and X1.
- **X3 Fresh-eyes review · P2** — once only design is left: the site as a first-time visitor and
  as a sceptical IT person, desktop and phone. Findings become items before X1.
- **T3 Name and descriptions · P2** — name proposals with reasons (free domain, no trademark
  clash), site and meta descriptions, manifest copy. Feeds T1.
- **T1 Site name and logo · P2** — header, title template, manifest, OG image, favicon; the
  GitHub repository's description, homepage and topics.
- **X1 Redesign · P2** — visual identity, layout for several tools and content pages, empty
  states, motion. Starts from the maintainer’s brief.
- **T5 One worker-messaging helper · P3** — with the UI/UX phase (maintainer). A
  `@lib/worker-rpc` module: the client (request ids, pending calls, abort, crash) and the
  worker's message loop once; the start-up message, error type and transferred buffers are
  options. Then drop its entries from `scripts/tidy-accepted.json`.
- **Q13 Screen-reader pass · P2 · after X1** — NVDA with Firefox and VoiceOver with Safari on
  iOS through the main flows; findings become items.
- **D30 Launch · P2 · Maintainer · last** — one announcement once D25, D26, X1 and the P1 items
  are live ([docs/strategy.md](docs/strategy.md)).
- **Q5 Visual regression · P3 · after X1** — `toHaveScreenshot` for the empty, list, error and
  done states, Chromium only; baselines generated in CI.
