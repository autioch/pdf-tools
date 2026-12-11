# PDF Tools — pdf.jakub.page

Privacy-first PDF utilities that run **entirely in the browser**. No uploads, no server-side
processing, no analytics, no ads. Currently: merging PDFs and images (JPEG, PNG, WebP, GIF, BMP, TIFF; HEIC and AVIF where the browser reads them),
splitting them into separate files (ZIP), choosing and rotating pages, opening
password-protected files, making files smaller, making scans searchable (OCR), flattening forms and notes, working offline once loaded.

UI language: **English**. Conversation with the maintainer may be in Polish.

## Non-negotiables

- **File contents never leave the device.** No `fetch`/XHR/beacon with user data, no third-party
  scripts, fonts, CDNs or analytics. The CSP in `netlify.toml` (`connect-src 'self'`) enforces
  this — never loosen it to make something work.
- **No inline scripts or styles** (CSP has no `'unsafe-inline'`). Astro bundles `<script>` tags to
  files; keep `inlineStylesheets: 'never'` and don't use `style=""` / `set:html` with scripts.
- **Static output only** (`output: 'static'`). No SSR, no Netlify Functions.
- Heavy PDF work runs in a **Web Worker** so the UI never freezes.

## Stack

Astro (static) · TypeScript (strictest) · Tailwind CSS v4 (via `@tailwindcss/vite`) · `@cantoo/pdf-lib` (maintained pdf-lib fork) · `pdfjs-dist` (page rendering) ·
Vitest · ESLint (typescript-eslint, eslint-plugin-astro) · Prettier. Node ≥ 22.12 (`.nvmrc`).
Hosted on Netlify (`netlify.toml`), domain `pdf.jakub.page`.

## Commands

```bash
npm run dev          # local dev server
npm run verify       # sources + format:check + lint + knip + dupes + astro check + tests + build + size + links — run before every commit
npm test             # vitest (unit tests)
npm run test:e2e     # playwright against the production build (run `npm run build` first)
npm run lint         # eslint (includes module-boundary rules)
npm run knip         # unused files, exports, types and packages (knip.jsonc lists the exceptions)
npm run dupes        # duplicated markup and code (scripts/check-dupes.mjs; --all lists near misses)
npm run tidy         # the cleanup pass: every finding in one list (see Cleanup pass)
npm run check        # astro check (types for .ts and .astro)
npm run format       # prettier --write
npm run size         # gzip bundle budgets (after build)
npm run links        # internal links and anchors in dist/ (after build; --external asks outside URLs too)
npm run html         # Nu HTML Checker on dist/ (after build; needs Java, CI runs it)
npm run lighthouse   # Lighthouse CI against dist/ (after build; CHROME_PATH=... without Chrome)
```

CI (`.github/workflows/ci.yml`) runs `npm run verify`, the E2E suite (Chromium, Firefox, WebKit)
and Lighthouse (`lighthouserc.json`: performance ≥ 0.95, accessibility 1, best practices and SEO
≥ 0.95) on every PR; E2E and Lighthouse are skipped when only Markdown (other than
`CHANGELOG.md`) or `docs/` changed, and
a new push cancels the PR's older run. `.github/workflows/security.yml` runs CodeQL and
OSV-Scanner on PRs, main and weekly; `docs/supply-chain.md` lists every supply-chain check and
how to accept a false positive. E2E runs in Playwright's Docker image, tagged with the
version in `package-lock.json`. Netlify
builds a deploy preview for each PR.

E2E tests (`e2e/`) serve `dist/` via `scripts/serve-dist.mjs` with the **production headers parsed
from `netlify.toml`**, and fail on any console error (CSP violations included) or request leaving
the origin. Without `npx playwright install`, point at an existing Chromium with
`PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome`.

## Workstyle

- **Short, concise, direct.** Cut filler; don't sugar-coat.
- **Vet every request** against industry standards, security and common sense; push back hard
  when it fails. The owner relies on this: it's the job, not a courtesy. When a request is wrong,
  unsafe, or has a clearly better option, lead with the objection, the evidence and the better
  option, then wait. "Don't build this" is a valid outcome. Bluntness must be earned by
  evidence, not opinion. If it passes, proceed.
- **Decide vs. ask, by reversibility × blast radius.** Don't stop on every unknown. Reversible,
  low-blast (naming, layout, a local refactor): pick the sensible default, act, note it. Always
  ask when it's irreversible or high-blast: deleting or overwriting user data, security,
  anything leaving the machine (push, deploy, send, publish), or money. A recurring ask becomes
  a codified default or an automated check, not a standing prompt. Codified defaults so far:
  D1 (Ready items and small changes: push, merge and deploy without asking, with CI and preview
  checks as the gate).
- **Name items with their title.** In chat, PRs and reports, never give a bare ID (F30, D18):
  add a short title, e.g. "F30 (flatten forms and notes)".
- **Ask with options.** When you do stop, offer multiple choice with your recommendation first,
  and record the answer where the work lives (`BACKLOG.md`, `docs/research.md`), not only in
  chat.
- **Durable rules live in the repo, not memory.** A convention that must hold across sessions
  belongs in tracked markdown, never only in agent memory.

## Workflow

The maintainer gives direction and feedback **in chat** (not via PR reviews). Plans and ideas live
in `BACKLOG.md`; research results and past decisions in `docs/research.md`. Finished items are
deleted from the backlog in the PR that finishes them. A change visitors can see or use also adds a line to
`CHANGELOG.md` (rendered on `/changelog`) in the same PR, under that day's date, in plain words
(`english-copy` skill). One small PR per change, from a feature branch; CI green + Netlify deploy preview
working before any merge; after merging, verify production at https://pdf.jakub.page.

- **Features / UI or UX changes / new dependencies / architecture changes:**
  1. Post a short plan in chat (what, how, files touched, open questions) and wait for approval.
  2. Then work autonomously until the PR is green; verify the flow on the deploy preview.
  3. Report in chat with the preview link and what to check; merge only after the maintainer
     says so.
- **Small, low-risk changes** (bug fixes, tests, docs, tooling, patch/minor dependency updates):
  no plan needed — open the PR, merge it yourself once CI is green and the preview works, then
  report briefly in chat what was merged.
- **Backlog items with status `Ready`** are approved plans (decision D1). Work them in the
  backlog's execution order without asking: one PR per item (several commits are fine), CI
  green, deploy preview checked with a script, merge it yourself, verify production, report in
  chat in a few lines, then take the next item. Stop and ask only for `Decision` items or a real
  blocker. If an item needs a choice the spec doesn't cover, pick the sensible default, note it
  in the PR and the report, and carry on.
- **Dependabot PRs** (weekly, npm and GitHub Actions): small changes; merge when CI is green and
  the preview works. Major version bumps get a look at the changelog first.
- When unsure which category a change falls into, treat it as a feature.

### Cleanup pass

When the maintainer asks for a cleanup ("porządki w kodzie"), run `npm run build` (for the
budgets), then `npm run tidy`, and work its numbered list; don't start a fresh survey.

- `[fix]` (knip, duplicates): remove or extract. If knip is wrong, add the exception to
  `knip.jsonc` with a comment saying why.
- `[judge]`: fix it, or add it to `scripts/tidy-accepted.json` with a one-line reason. If the
  fix is bigger than the cleanup, add a `BACKLOG.md` item and name it in the reason.
- Done when tidy prints 0 findings. One PR, merged like any small change.
- Something found by hand that a script could find: add the check to `scripts/tidy.mjs` (or the
  gate) in the same PR, so the next pass finds it. Rule from the code: export only what another
  module uses (knip enforces it); exports used only by unit tests are fine.

### Shipping a PR (agent)

Keep the loop fast and quiet; CI is the full gate, so don't repeat it locally.

1. Before pushing: `npm run verify`, plus only the E2E specs the change touches (Chromium). CI
   runs every spec in three browsers in about 2 minutes. `npm run html` locally only for new
   pages or markup-heavy changes (CI runs it anyway). Markdown isn't formatted by Prettier.
2. Open the PR, then run `scripts/pr/wait.sh <n> [path] [text]` in the background and read its
   one-line verdict when it finishes. Don't subscribe to PR activity: the script covers preview,
   checks, flaky retries and merge state, and the extra events are noise. If the session subscribes
   on its own, unsubscribe.
3. `READY` → `scripts/pr/merge.sh <n> [path] [text]` (squash, restart the branch from main,
   wait for production). `NOT READY` → read the failing job's log and fix the root cause.
4. Report once per item, when it's merged and verified: a few lines, with the item title and PR
   link. No interim "waiting for CI" messages.
- Keep questions batched and few; prefer a sensible default plus a note over blocking.

**Product shape for now:** a single-page app. The visitor opens the page, adds files, sets what
they want, and gets the result file. New tools fit into this page (the file cards and the output
options), not into separate pages. File details and notices stay visible; UI/UX cleanup comes
after the feature set is complete.

## Architecture

Code is split into layers that behave like small internal npm packages. Each module has a public
`index.ts`; **import only through it** (`@lib/pdf`, never `@lib/pdf/merge`). Dependencies point
downward only. ESLint (`eslint.config.js`) enforces these rules — don't disable them; if a rule
blocks you, the design probably needs a new module or a change to a public API.

```
src/
  shared/            @shared        Pure, environment-agnostic utils (format, store, ids, errors).
                                    Depends on nothing.
  lib/               @lib/<name>    Reusable, feature-agnostic building blocks.
    pdf/                            Pure PDF operations (merge, inspect). The ONLY place that
                                    imports `@cantoo/pdf-lib`. No DOM — runs in Node, Worker or browser.
    pdf-worker/                     Runs @lib/pdf in a Web Worker. Typed request/response protocol
                                    + client. Main-thread code must use this, not @lib/pdf
                                    (only `import type` from @lib/pdf is allowed outside it).
    pdf-render/                     Draws pages (thumbnails) with pdf.js in its own lazy Web
                                    Worker, with scripting and system fonts off. The ONLY place
                                    that imports `pdfjs-dist`.
    files/                          Browser file I/O: read bytes, detect PDF by signature, safe
                                    file names, save/download.
    ocr/                            Text recognition with tesseract.js (lazy). The ONLY place that
                                    imports `tesseract.js`; its worker, engine and language data
                                    are self-hosted under /ocr/.
    tiff/                           TIFF decoding (utif), loaded by the PDF worker only when a TIFF
                                    file is added. The ONLY place that imports `utif`.
    offline/                        Service worker (built to /sw.js by scripts/service-worker.mjs,
                                    no imports) and its idle-time registration.
    dom/                            Generic DOM helpers: typed `data-ref` lookup, templates,
                                    event delegation, drop zone.
  features/          @features/<name>  One folder per tool. Wires lib + shared into behaviour.
    merge/
      state.ts                      Pure state + transitions + selectors (unit-tested).
      view.ts                       DOM rendering & events only; no business logic.
      controller.ts                 Glue: store ↔ view ↔ services. Exposes mountX(root).
      index.ts                      Public API (mountX).
  components/        @components    Astro markup. Tool components render static HTML with
                                    `data-ref` / `data-slot` / `data-action` hooks and a <script>
                                    that calls the feature's mount function.
  layouts/           @layouts       Page shells.
  pages/                            Routes (one page per tool as they're added).
  styles/global.css                 Tailwind entry + theme tokens (@theme) + small @utility classes.
```

Allowed dependencies: `pages → layouts/components → features → lib → shared`.
`shared` imports nothing internal; `lib` never imports `features`/UI; only `lib/pdf` imports
`@cantoo/pdf-lib`.

### Adding a new tool (e.g. split)

1. Add the pure operation to `src/lib/pdf/` (+ tests), export it from its `index.ts`.
2. Register it in `src/lib/pdf-worker/protocol.ts` (`Operations`) and the `handlers` map in
   `worker.ts`.
3. Create `src/features/<tool>/` with `state.ts` (+ tests), `view.ts`, `controller.ts`, `index.ts`.
4. Add `src/components/<Tool>Tool.astro` (markup + mount script) and `src/pages/<tool>.astro`.
5. If something is reusable across tools, move it down to `lib/` or `shared/`.

## Conventions

- **Naming:** files `kebab-case.ts`; Astro components `PascalCase.astro`; functions and
  variables `camelCase`; types and classes `PascalCase`; constants that are true config
  `UPPER_SNAKE_CASE`. Named exports only — no default exports (Astro pages/components and config
  files excepted, where the tool requires them).
- **Comments:** JSDoc on every export of a module's public `index.ts` API. Inside code, comment
  _why_ (a constraint, a browser quirk, a non-obvious decision), never _what_ the next line does.
  No commented-out code; no TODOs without a matching `BACKLOG.md` entry.
- **Visitor-facing text** (page copy, buttons, labels, status/error messages, `aria-label`s, meta
  tags): use the `english-copy` skill (`.claude/skills/english-copy/SKILL.md`) when writing or
  changing any of it. It must not read as AI-written or as marketing.
- **Bundle budgets** (gzip, enforced by `npm run size` in `verify`/CI): main-thread JS ≤ 22 KB
  total, CSS ≤ 10 KB total, each worker ≤ 260 KB, the lazy TIFF decoder ≤ 40 KB, the page renderer (our worker + pdf.js's) ≤ 550 KB. Keep heavy code in workers and lazy-loaded.
  Raise a budget only with a reason in the PR description.
- **Small files, one responsibility each.** Prefer pure functions; isolate side effects at the
  edges (controller, `lib/files`, `lib/dom`).
- TypeScript `strictest`; `import type` for types (`verbatimModuleSyntax`); no `any`, no
  non-null assertions — narrow instead.
- State is immutable; transitions are pure `(state, …) => state` functions returning the same
  reference when nothing changes.
- Never put user-controlled strings into `innerHTML`; use `textContent` + `<template>` clones.
- Detect file types by content (magic bytes), not by extension/MIME.
- Accessibility: real `<button>`s and `<label>`s, `aria-label`s that include the file name,
  `role="status"` for progress messages, visible focus styles, focus preserved across re-renders,
  keyboard-only flow must work.
- Styling: Tailwind utility classes in markup; theme tokens in `@theme`. Light theme only
  (decided 2026-12-08): no `dark:` classes.
- Unit tests live next to code as `*.test.ts`; user flows go in `e2e/*.spec.ts` (query by role
  and accessible name, like a user would). Test pure modules (`shared`, `lib/pdf`, `lib/files`,
  `features/*/state.ts`). Generate PDF fixtures in code (`lib/pdf/test-utils.ts`). The one exception
  is `e2e/corpus/`: small public real-world files, each with its source and licence in the
  folder's README. `src/lib/pdf/corpus.test.ts` runs every operation on them and checks the
  output with qpdf and pdf.js (helpers in `src/lib/pdf/testing/`, test-only). A new operation
  gets a case there.
- Dependencies: add only when clearly worth it; prefer small, maintained, dependency-light
  packages. Anything that phones home is forbidden.
- Commits: small, focused, imperative mood. Run `npm run verify` first.

## Gotchas

- Encrypted PDFs are rejected (`PdfError` code `encrypted`) unless the password is given
  (`PDFDocument.load(bytes, { password })`).
- Byte buffers sent to the worker are **transferred** (detached) — re-read from the `File` if you
  need the bytes again. The merge flow keeps `File` references, not bytes, to save memory, and
  sends files one at a time (`mergeStart`, `mergeAdd`, `mergeFinish`): never collect every
  file's bytes before sending. `merge-session.test.ts` checks the memory bound (needs
  `--expose-gc`, set in `vitest.config.ts`).
- pdf.js fetches its standard fonts and image decoders at run time from `/pdfjs/`.
  `scripts/copy-pdfjs-assets.mjs` copies them into `public/pdfjs/` (git-ignored) before
  `dev` and `build`.
- pdf.js draws in our worker, where there is no `document`: `render-worker.ts` passes
  `OffscreenCanvasFactory` and `NoFilterFactory` (`worker-factories.ts`). Without them pages
  with large images (scans, photos) fail to render. Test rendering with such pages, not blank ones.
- OCR files (tesseract.js worker, three engine builds, `eng`/`pol` data) are copied into
  `public/ocr/` (git-ignored) by `scripts/copy-ocr-assets.mjs` before `dev` and `build`. Never let
  tesseract.js use its defaults: they fetch from a CDN and use a `blob:` worker. The engine is
  WebAssembly, which is why the CSP has `'wasm-unsafe-eval'` (decision D4); it allows compiling
  WebAssembly only, not JS `eval`.
- The service worker precaches `/` and every `/_astro/*` file, and caches `/pdfjs/*` and
  `/ocr/*` on first use. A new file the page needs at run time outside those paths won't work
  offline unless it is added to the precache list in `scripts/service-worker.mjs`.
- The PNG icons in `public/` are rendered from `favicon.svg` by `node scripts/icons.mjs` and
  committed; run it again after changing the favicon. The Open Graph image `public/og-image.png`
  is rendered the same way from `scripts/og-image.svg` by `node scripts/og-image.mjs`.
- `@astrojs/sitemap` writes `sitemap-index.xml`; unlisted pages (noindex) are filtered out in
  `astro.config.mjs`. A new unlisted page goes into that filter.
- `dist/licenses.txt` (linked from the footer) is written by `scripts/licenses.mjs` after each
  build: our licence, every package reachable from its `ROOTS`, and the non-npm assets (pdf.js
  fonts and decoders, Leptonica, the OCR language data). A new package the browser code imports
  directly goes into `ROOTS`; a new served asset with its own licence goes into `ASSETS`.
- `astro preview` does not apply `netlify.toml` headers; use `node scripts/serve-dist.mjs` to
  test with the real CSP.
