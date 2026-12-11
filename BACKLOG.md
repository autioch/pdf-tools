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

- **F25 Pages as images · P3** — export chosen pages as JPEG or PNG in a ZIP.
- **F28 Signature or stamp image · P2** — place a PNG on a page (click, drag, resize, keyboard
  presets). Not a digital signature, and the copy says so.
- **F29 Text watermark · P3**
- **F38 Show each file’s page size · P3** — the result keeps the sources’ page size unless "Page
  size" is set, but the card doesn’t show it, so a non-A4 file goes unnoticed. Show "848 × 1168
  pt", "A4" or "Letter" when it matches, "mixed sizes" when pages differ. UI change: plan first.
- **T5 One worker-messaging helper · P3** — the two worker clients (`lib/pdf-render`,
  `lib/pdf-worker`) and their workers repeat the request bookkeeping. They differ in start-up,
  abort and error types, so the shared API needs care. Then drop its entries from
  `scripts/tidy-accepted.json`.

## Last: review, identity and design

- **D7 Name, logo and redesign brief** — the maintainer’s input. Needed before T1, T3 and X1.
- **X3 Fresh-eyes review · P2** — once only design is left: the site as a first-time visitor and
  as a sceptical IT person, desktop and phone. Findings become items before X1.
- **T3 Name and descriptions · P2** — name proposals with reasons (free domain, no trademark
  clash), site and meta descriptions, manifest copy. Feeds T1.
- **T1 Site name and logo · P2** — header, title template, manifest, OG image, favicon.
- **X1 Redesign · P2** — visual identity, layout for several tools and content pages, empty
  states, motion. Starts from the maintainer’s brief.
- **Q5 Visual regression · P3 · after X1** — `toHaveScreenshot` for the empty, list, error and
  done states, Chromium only; baselines generated in CI.
