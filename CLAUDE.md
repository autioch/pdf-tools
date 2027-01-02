# PDF Tools — pdf.jakub.page

PDF utilities that run **entirely in the browser**: no uploads, no server-side processing, no
analytics, no ads. Merging PDFs and images (JPEG, PNG, WebP, GIF, BMP, TIFF; HEIC and AVIF where
the browser reads them), splitting into a ZIP, choosing and rotating pages, saving the text, opening
password-protected files, making files smaller, OCR, flattening forms and notes, offline use.

UI language: **English**. Conversation with the maintainer may be in Polish.

## Non-negotiables

- **File contents never leave the device.** No `fetch`/XHR/beacon with user data, no third-party
  scripts, fonts, CDNs or analytics. The CSP in `netlify.toml` (`connect-src 'self'`) enforces
  it: never loosen it to make something work.
- **No inline scripts or styles** (no `'unsafe-inline'`). Keep `inlineStylesheets: 'never'`; no
  `style=""`, no `set:html` with scripts.
- **Static output only.** No SSR, no Netlify Functions.
- Heavy PDF work runs in a **Web Worker** so the UI never freezes.

## Stack

Astro (static) · TypeScript (strictest) · Tailwind CSS v4 · `@cantoo/pdf-lib` · `pdfjs-dist` ·
`tesseract.js` · Vitest · Playwright · ESLint · Prettier. Node ≥ 22.12. Netlify, `pdf.jakub.page`.

## Commands

```bash
npm run dev          # local dev server
npm run verify       # sources, format, lint, knip, dupes, astro check, tests, build, size, links: before every commit
npm run test:e2e     # playwright against dist/ (build first)
npm run tidy         # the cleanup pass (see Cleanup pass)
npm run html         # Nu HTML Checker on dist/ (needs Java)
npm run lighthouse   # Lighthouse CI on dist/
```

`knip.jsonc` lists knip's exceptions; `npm run dupes -- --all` shows near-miss duplicates.

CI runs `verify`, E2E in Chromium, Firefox and WebKit (Playwright's Docker image), and Lighthouse
(performance ≥ 0.95, accessibility 1, the rest ≥ 0.95). E2E and Lighthouse skip PRs that change
only Markdown (except `CHANGELOG.md`) or `docs/`. `security.yml` runs CodeQL and OSV-Scanner;
`docs/supply-chain.md` lists every supply-chain check and how to accept a false positive.

E2E serves `dist/` with the production headers from `netlify.toml` (`scripts/serve-dist.mjs`)
and fails on any console error or request leaving the origin. Without installed browsers, set
`PLAYWRIGHT_CHROMIUM_PATH`.

## Workstyle

- **Short, concise, direct.** Cut filler; don't sugar-coat.
- **Vet every request** against industry standards, security and common sense, and push back
  when it fails: lead with the objection, the evidence and the better option, then wait. "Don't
  build this" is a valid outcome. Bluntness is earned by evidence, not opinion.
- **Decide vs. ask by reversibility × blast radius.** Reversible and low-blast: pick the sensible
  default, act, note it. Ask when it's irreversible or high-blast: user data, security, anything
  leaving the machine, money. A recurring ask becomes a codified default (D1) or a check.
- **Name items with their title**, never a bare ID: "F30 (flatten forms and notes)".
- **Ask with options**, recommendation first, and record the answer in `BACKLOG.md` or
  `docs/decisions.md`.
- **Durable rules live in tracked Markdown**, never only in agent memory.

## Workflow

Direction and feedback come **in chat**. Work to do: `BACKLOG.md`; decisions in force:
`docs/decisions.md`; what the product does: `docs/product-spec.md`, updated in the PR that changes
it; the second version's layout and look: `docs/v2-design.md`. A finished item is deleted from the backlog in its PR. A change visitors can
see adds a line to `CHANGELOG.md` (rendered on `/changelog`) under that day's date (`english-copy`
skill). One small PR per change; CI green and the preview working before merge; production
checked after.

- **Features, UI/UX changes, new dependencies, architecture:** plan in chat (what, how, files,
  open questions), wait for approval, build until green, report with the preview link; merge only
  when the maintainer says so.
- **Small changes** (fixes, tests, docs, tooling, patch/minor bumps) and **`Ready` items** (D1):
  no plan; merge yourself once CI and the preview pass, then report. Ready items go in backlog
  order, one PR each. A choice the spec doesn't cover: sensible default, noted in PR and report.
- **Dependabot PRs**: small changes; read the changelog of a major bump first.
- Unsure which category: treat it as a feature.

### Cleanup pass

For a cleanup ("porządki w kodzie" or in the docs): `npm run build`, then `npm run tidy`, and work
its numbered list instead of a fresh survey.

- `[fix]`: remove or extract. A knip false positive goes into `knip.jsonc` with the reason.
- `[judge]`: fix it, or add it to `scripts/tidy-accepted.json` with a one-line reason; a fix too
  big for the pass becomes a `BACKLOG.md` item named in the reason.
- Done at 0 findings. One PR, merged like a small change.
- Found by hand but checkable by a script: add the check to `scripts/tidy.mjs` in the same PR.

### Shipping a PR (agent)

CI is the full gate; keep the loop fast and quiet.

1. Before pushing: `npm run verify` plus the E2E specs the change touches (Chromium); `npm run
   html` only for new pages or markup-heavy changes.
2. Open the PR, run `scripts/pr/wait.sh <n> [path] [text]` in the background, read its verdict.
   Don't subscribe to PR activity (unsubscribe if the session does it on its own).
3. `READY` → `scripts/pr/merge.sh <n> [path] [text]`. `NOT READY` → fix the root cause from the
   failing job's log.
4. Report once per item, after merge: a few lines with the item title and PR link.

**Product shape:** one page. The visitor adds files, sets options, gets the result file. New
tools are options on that page (file cards, output options). Content pages are separate routes.
The second version is built on the branch `v2` to `docs/v2-design.md`; until it replaces
the first, `main` takes only fixes (D37).

## Architecture

Layers behave like small internal packages: each module has a public `index.ts`, **import only
through it** (`@lib/pdf`, never `@lib/pdf/merge`), dependencies point downward. ESLint enforces
it; if a rule blocks you, the design needs a new module or API, not a disable.

```
src/
  shared/      @shared        Pure utils (format, store, ids, errors). Imports nothing internal.
  lib/         @lib/<name>    Feature-agnostic building blocks; never import features or UI.
    pdf/                      PDF operations, no DOM. The only importer of `@cantoo/pdf-lib`.
    pdf-worker/               Runs @lib/pdf in a worker (protocol + client). The main thread
                              uses this; it may only `import type` from @lib/pdf.
    pdf-render/               Page drawing with pdf.js in its own lazy worker. The only
                              importer of `pdfjs-dist`.
    files/                    Read bytes, detect types, safe names, save, ZIP.
    ocr/                      tesseract.js, lazy, self-hosted under /ocr/. Its only importer.
    tiff/                     TIFF decoding (utif), loaded by the PDF worker on demand.
    offline/                  Service worker (built to /sw.js) and its registration.
    dom/                      `data-ref` lookup, templates, delegation, drop zone, sortable.
  features/merge/             The tool: state.ts (pure, tested), engine.ts (store, intake, saves,
                              page drawing and workers behind plain actions; no DOM), view.ts
                              with file-lines.ts, settings-view.ts, more-settings-view.ts and
                              the lazy details-view.ts (DOM only, call the actions), status-text.ts and
                              settings-summary.ts (pure: the tool's messages),
                              controller.ts (mountMerge: engine ↔ view), index.ts.
  components/  @components    Astro markup with data-ref/data-action hooks; mount scripts.
  layouts/     @layouts       Page shells.
  pages/                      Routes: the tool on /, content pages.
  styles/global.css           Tailwind entry, @theme tokens, small @utility classes.
```

A new operation: pure function in `lib/pdf` (+ tests and a corpus case), registered in
`pdf-worker/protocol.ts` and `worker.ts`, wired through `features/merge`. Anything reusable moves
down to `lib/` or `shared/`.

## Conventions

- **Naming:** files `kebab-case.ts`, components `PascalCase.astro`, `camelCase` values,
  `PascalCase` types, `UPPER_SNAKE_CASE` for true config. Named exports only (Astro and config
  files excepted).
- **Comments:** JSDoc on every public `index.ts` export. In code, comment why, never what. No
  commented-out code; a TODO needs a `BACKLOG.md` item.
- **Docs (Markdown):** state what is true now and why; the code shows how. No history (that's
  `git log` and `CHANGELOG.md`), no plans (only `BACKLOG.md`), no dates except deadlines and
  changelog headings. Link the file that owns a rule instead of repeating it. No decoration: bold
  only for the term an item defines, tables only for real tables. `npm run tidy` flags drift.
- **Visitor-facing text:** the `english-copy` skill, always.
- **Bundle budgets** (gzip, `npm run size`) are set in `scripts/check-bundle-size.mjs`. Code a
  visitor may never use loads lazily and gets its own budget. Raise one only with a reason in
  the PR.
- **Small files, one job each.** Pure functions; side effects at the edges (engine,
  `lib/files`, `lib/dom`). Export only what another module uses (knip); exports for unit tests
  are fine.
- TypeScript strictest; `import type` for types; no `any`, no non-null assertions.
- State is immutable; transitions are pure and return the same reference when nothing changes.
- Never put user-controlled strings into `innerHTML`; `textContent` and `<template>` clones.
- Detect file types by content (magic bytes), never by extension or MIME.
- Accessibility: real buttons and labels, `aria-label`s with the file name, `role="status"` for
  progress, visible focus, focus kept across re-renders, full keyboard flow.
- Styling: Tailwind classes in markup, tokens in `@theme`, light theme only (no `dark:`).
- Tests: unit tests next to code (`*.test.ts`) for pure modules; user flows in `e2e/*.spec.ts`,
  queried by role and name. PDF fixtures are generated in code (`lib/pdf/test-utils.ts`), except
  `e2e/corpus/` (public files, sources in its README), which `corpus.test.ts` runs every
  operation on and checks with qpdf and pdf.js.
- Dependencies: only when clearly worth it; small and maintained. Nothing that phones home.
- Commits: small, imperative mood, `npm run verify` first.

## Gotchas

- Encrypted PDFs fail with `PdfError` `encrypted` unless the password is given.
- Buffers sent to a worker are **transferred** (detached). The merge flow keeps `File`s and sends
  one file at a time (`mergeStart`, `mergeAdd`, `mergeFinish`) so memory stays bounded;
  `merge-session.test.ts` checks it (needs `--expose-gc`, set in `vitest.config.ts`).
- pdf.js loads fonts and image decoders from `/pdfjs/`, and tesseract.js its worker, engine and
  language data from `/ocr/`; both are copied into `public/` (git-ignored) before `dev` and
  `build`. Never let tesseract.js use its defaults: they fetch from a CDN and use a `blob:`
  worker. The engine is WebAssembly, hence `'wasm-unsafe-eval'` (D4).
- pdf.js draws in our worker without a `document`: `render-worker.ts` passes
  `OffscreenCanvasFactory` and `NoFilterFactory`, or pages with large images fail. Test
  rendering with scans, not blank pages.
- The service worker precaches `/` and `/_astro/*` and caches `/pdfjs/*` and `/ocr/*` on use, in
  a cache kept across updates until those files change. A runtime file elsewhere needs adding to
  `scripts/service-worker.mjs` to work offline.
- PNG icons and `og-image.png` are rendered from SVG by `scripts/icons.mjs` and
  `scripts/og-image.mjs` and committed; rerun after changing the source.
- `@astrojs/sitemap` skips unlisted pages via the filter in `astro.config.mjs`; add new ones there.
- `scripts/licenses.mjs` writes `dist/licenses.txt`. A package the browser imports directly goes
  into `ROOTS`; a served asset with its own licence into `ASSETS`.
- `astro preview` ignores `netlify.toml` headers; use `scripts/serve-dist.mjs` for the real CSP.
