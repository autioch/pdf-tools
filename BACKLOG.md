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

## Ready, in this order

Specs agreed with the maintainer; their UI changes are approved.

- **F38 Page size hint · P3** — the file card already shows each file’s page size. When
  "Page size" is "Keep as is" and the pages of the ready files aren’t all one standard size, a
  hint under the option says so: "Pages keep their size, 299 × 412 mm. Choose A4 or Letter to
  change it." or, for several sizes, "Pages keep their own sizes: 299 × 412 mm, A4. Choose A4 or
  Letter to make them match." No hint when every page is the same standard size.
- **F25 Pages as images · P3** — a third output beside "One PDF" and "Separate PDFs in a ZIP": the chosen
  pages of every file saved as images. Format JPEG (default) or PNG; resolution 72, 150
  (default) or 300 dpi. pdf.js draws one page at a time in the render worker, within its pixel
  cap. One page saves as an image file, more go into a ZIP (`report-p3.jpg`). PNG pages have a
  white background. No new dependencies.
- **F29 Text watermark · P3** — output option "Add a watermark": the text, where (across the
  page diagonally, default, or along the bottom) and how strong (light, default, or strong).
  The PDF worker draws the text with the system sans-serif font on an `OffscreenCanvas` and
  stores it as one transparent PNG used on every page, so any language works without a font
  file. The copy doesn’t promise protection: a watermark can be removed in an editor.
- **F28 Signature or stamp image · P2** — on a file card, "Add a signature or stamp": a PNG
  (transparency kept) or JPEG, with "Remove white background" for a photo of a signature on
  paper. Which pages: last (default), first, every page, or a number. Where: preset spots
  (bottom right default, bottom left, bottom center, top right) and a size slider, with a
  preview of the page and a box showing the spot. The image becomes part of the page. Copy says
  it isn’t a digital signature. Tests cover rotated pages and pages whose crop box doesn’t start
  at 0,0. Dragging the box comes later, if wanted.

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
