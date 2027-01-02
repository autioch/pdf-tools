# Decisions

The rules the code and the site follow, each with its reason. "(maintainer)" marks the
maintainer's choice; the rest are defaults the maintainer accepted. Work still to do lives in
`BACKLOG.md`; libraries in [pdf-libraries.md](pdf-libraries.md).

## Product

- **D25 What the site stands for** (maintainer). No niche: it wins on the combination. Every page,
  text and design choice serves these five, in this wording or close to it:
  - **Free.** As often as you like, no account.
  - **Private.** Your files never leave your device.
  - **Offline.** Works without internet once loaded.
  - **One page.** Add files, choose, save one result.
  - **Starts at once.** Nothing to upload, so no waiting.

  "Private" is said as the fact the CSP guarantees, never as "100%" (D21). In short: simple,
  private PDF work in one place.

- **D26 The site stays on `pdf.jakub.page`** (maintainer), a subdomain of the maintainer's own
  domain. The name is chosen as D7 says.
- **D28 Contact: a link to `jakub.page`** (maintainer). The site has no email address; GitHub issues
  take bugs and ideas.
- **D31 English only** (maintainer). One set of copy and tests; readers in Polish tech
  communities read English. A second language only if feedback asks for it.
- **D29 The page never reports anything by itself** (maintainer). No analytics script, pixel or
  event counting, Plausible and self-hosted tools included: each sends data on every visit and
  would need a looser CSP. Usage is read from outside the page: Google Search Console (verified
  by DNS, no code on the site) and GitHub stars, issues and links. The one exception allowed
  later: a report the visitor sends by ticking a box, showing exactly what is sent (Q19).
- **D27 Money: one donation link, after the launch** (maintainer). A plain link (GitHub Sponsors
  or similar) on About and in the README; never in the tool, no prompt, no counter. No paid
  version, ads, affiliate links or sponsor logos. The site's value is indirect: it is a
  portfolio. Before it goes live: how donations to a private person are taxed in Poland, and what
  the Privacy page says the donation platform sees.
- **Tools on one page, content on separate routes.** Add files, set options, get the result
  file. Each new tool is an option on that page (maintainer).
- **Options stay visible while features are added.** Which ones stay visible and which fold
  away is decided in the UI/UX phase (X1, [fresh-eyes-review.md](fresh-eyes-review.md)) (maintainer, D18). Automatic safety steps
  (removing scripts, attachments, launch actions) have no option.
- **Claims only the code guarantees.** No "100%", no slogans. "No limits" means the number of
  uses: free to use as often as you like (maintainer, D21).
- **What the site doesn't do, and why**: for us in full in [not-supported.md](not-supported.md),
  for visitors as a short list on `/about/#not-supported`. A feature the maintainer rejects is
  removed from `BACKLOG.md` and added to both, with its reason (maintainer).
- **The site organizes PDFs; it doesn't write on them** (maintainer). Pages, order, size, safety
  and the output format are in scope. Editing text, adding notes or drawings and filling in forms
  belong in the source file or a PDF editor, before or after. Page numbers, watermarks and a
  signature or stamp picture are the exceptions already built: they add to a page and change
  nothing on it.
- **Converting a PDF: text only** (maintainer). Word, Excel and PowerPoint output means guessing
  the layout, and good guesses need a large paid engine. Text is what a PDF holds reliably.
- **No HSTS preload** (maintainer). It would cover all of `jakub.page`, takes months to undo,
  and `.page` is HTTPS-only in browsers already.
- **D36 The product specification** (maintainer). [product-spec.md](product-spec.md) says what
  the product does, never how a page shows it, and stays as the product's specification. It
  served two design concepts made from it alone, each in its own repository; they are input to
  the second version (D38), not its plan.
- **D37 The second version is built apart; `main` is frozen** (maintainer). The new interface is
  written from scratch on its own branch, with its own preview, and replaces the current one
  in one merge when it is ready. Until then `main` takes only fixes, so the two never need the
  same feature twice. The code that doesn't touch the interface (`lib/`, `shared/`, the state
  and the workers) carries over.
- **D38 The second version's layout and look** (maintainer): [v2-design.md](v2-design.md). One
  page from top to bottom: header, one sentence, result settings with the rest folded, adding
  files, one line per file with the rest folded, a short footer. Light only, wide, plain; a
  red–orange main colour that destructive actions never share.
- **D40 The tool's main-thread code loads whole, with the page** (maintainer). The result panel
  works before any file is added, so the state, the store and the settings views are needed at
  once; what could wait for the first file is about 9 KB gzip of 24.5 KB. Measured: Lighthouse
  mobile 0.99 to 1, LCP 1.1 s, TBT 0 ms, and the service worker caches the chunk, so the saving
  is paid once per device. A second loading path, with files dropped before it arrives, isn't
  worth that. The budget is 26 KB; code a visitor may never use still loads lazily.
- **D7 Name and logo** (maintainer). The site stays on `pdf.jakub.page` (D26) and is called
  PDF Tools. "PDF" is the format's generic name; never "Adobe",
  "Acrobat" or the Acrobat logo, which Adobe's guidelines forbid in product names. The logo brings a PDF file to mind with shapes of its own ([v2-design.md](v2-design.md)).

## Process

- **D1 Ready items and small changes ship without asking**: CI and the preview check are the
  gate (maintainer). How: `CLAUDE.md` § Workflow.
- **The main-thread budget may grow by a few KB** when a feature needs it, with the reason in
  the PR (maintainer, D22).

- **D39 `svgo` gets newer `css-select` and `css-what`** through `overrides` in `package.json`.
  Astro's `svgo` 4.1 asks for majors with high advisories (`domutils` up to 4.0.2, `css-what` up
  to 8.0.0); the fixed versions are only in the next majors. `svgo` gives the same output with
  them, and it runs only at build on our own SVGs. Drop the override once `svgo` asks for them
  itself.

## PDF handling

- **D2 `@cantoo/pdf-lib`**, the maintained pdf-lib fork: it decrypts with a known password and
  encrypts; the original has had no fixes since 2021. Hence the 260 KB worker budget.
- **D3 pdf.js renders pages** in its own lazy worker (budget 550 KB), loaded with the first file.
- **D4 `'wasm-unsafe-eval'` in the CSP.** OCR and qpdf are WebAssembly. It allows compiling
  WebAssembly only, not JS `eval`.
- **D33 No Trusted Types; ESLint bans HTML sinks instead** (maintainer). With
  `require-trusted-types-for 'script'` every `new Worker` fails, so it needs a policy for our
  workers and a wrapper around the tesseract.js worker. The CSP already stops injected scripts
  from running, and the code has no HTML sinks, so ESLint keeps it that way.
- **D5 OCR downloads on first use**: about 1 MB engine plus 0.7–3 MB per language, each
  language on its own. Languages: English, French, German, Polish and Spanish. The service
  worker keeps them in a cache that outlives page updates; the footer downloads one or all for
  offline use, and the installed app fetches English and the browser's language by itself
  (maintainer).
- **D8 Size limits**: warn above 300 MB in total, refuse a single file over 1 GB. Browsers can't
  reliably hold more in one buffer.
- **D9 Links survive, active content doesn't.** Plain web links (`/URI`) are kept; scripts,
  launch actions, form submission, attachments and page open/close actions are removed.
- **D10 Owner-password limits are kept by default**, with a checkbox to remove them (maintainer).
  Such a file opens without a password; the limits are flags readers choose to honour. Most
  tools drop them, but EU law (InfoSoc art. 6) may treat them as a protection measure, and a
  tool that silently removes them is the risky case. The visitor's own files are the normal
  case, so removing stays one click away.
- **D19 Shrinking keeps diagrams sharp** (maintainer). JPEG smudges sharp edges, so with "Keep
  diagrams and screenshots sharp" on, a Flate image with at most 256 colors is scaled down and
  stays lossless; more colors become JPEG. A screenshot with smoothed text has thousands of
  colors and counts as a photo; revisit if that shows as smudged text.
- **D20 Files go to the worker one at a time** and are freed once their pages are copied, so
  memory stays bounded (`CLAUDE.md` § Gotchas).
- **D23 A page is blank under 0.02% ink.** Measured on pages drawn 150 px wide without the edge
  bands: one word is 0.1–0.3%, "Signed: Ann" 0.08%, a page number or scanner noise 0%. A higher
  threshold would offer pages with a single word for removal.
- **D24 Tags are kept only when every file has them.** A screen reader that follows tags skips
  untagged content, so a half-tagged result would hide pages; untagged is safer. Each file's
  tree is rebuilt (`src/lib/pdf/tags.ts`): elements of pages left out are dropped, reordered
  pages are read in their new order, and several files become one `Document` with a `Part`
  each, carrying the file's language. The tree's links to removed annotations go too, or a
  removed attachment would stay in the file through the tree.
- **Fitting pages to one size** embeds each page as a form XObject, so text and vectors stay
  sharp. Page size is physical (points), separate from image resolution: fitting never changes
  dpi.
- **Not written**: PDF 2.0-only features. Adobe's royalty-free patent licence covers ISO
  32000-1 (PDF 1.7) only.

## Testing

- **Properties, not golden files.** Output bytes change with every library update while staying
  correct. Tests check that qpdf and pdf.js accept the result, that the facts match (pages, sizes,
  text, outline, fields) and that rendered pages match the source.
- **Real files** in `e2e/corpus/`: small, public, licence-clear, never personal.

## Licences

- Everything shipped allows use on a public site, and none is copyleft for our code. Minified
  bundles lose their notices, so `scripts/licenses.mjs` writes `/licenses.txt`.
- The OCR language data is credited as Apache-2.0 (`tessdata_best`), whatever its npm package says.

## Competitors

Popular web tools upload files and ration free use. BentoPDF (AGPL-3.0, many more tools) and
this site process files in the browser; Stirling PDF runs on the visitor's own server. The
comparison: [competitors.md](competitors.md); the positioning choice: [strategy.md](strategy.md)
(D25).
- **D32 No self-hosting guide** (maintainer). `dist/` is a static build and `netlify.toml`
  holds its headers; an organization that hosts its own copy takes them from there.
- **D34 No OpenSSF Scorecard** (maintainer). The checks it runs are met by the setup in
  [supply-chain.md](supply-chain.md) ([audit.md](audit.md)); a score would add an allowed action
  and a number that one-maintainer checks pull down, not new protection.
- **D35 No file handler or share target** (maintainer). They work only in the installed app in
  Chromium (file handler) and Chrome on Android (share target); adding files on the page works
  everywhere.
