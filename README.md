# PDF Tools

Merge, split and shrink PDFs at **[pdf.jakub.page](https://pdf.jakub.page)**, right in your
browser. Files are never uploaded: the page does all the work on your device, works offline once
loaded, and is free to use as often as you like, with no account.

What it does: merge PDFs and images (JPEG, PNG, WebP, GIF, BMP, TIFF; HEIC and AVIF where the
browser reads them), split into a ZIP, choose, order and turn pages, open password-protected
files, set a password, make files smaller, make scans searchable (OCR), compare files, save pages
as images or the text as a .txt file, add page numbers, a watermark or a signature picture, and
flatten forms and notes. The full list is [`public/llms.txt`](public/llms.txt); what it doesn’t
do, and why, is on [/not-supported/](https://pdf.jakub.page/not-supported/).

## How you can check that files stay on your device

The claim rests on one HTTP header, not on a promise. Every page is served with this Content
Security Policy ([`netlify.toml`](netlify.toml)):

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; …
```

`connect-src 'self'` means the browser refuses any request from the page to another site, so the
code can’t send a file anywhere, even if it tried. To check it yourself:

- Open the developer tools, add a file and watch the Network tab: every request goes to
  `pdf.jakub.page`.
- Load the page, turn on airplane mode and use it: it keeps working.
- Read the response headers of any page, or the source here.

There is no code from anyone else on the page: no analytics, fonts, CDNs or ads. The OCR engine
and its language data are served from the site itself. The footer names the commit each page was
built from, so you can match what runs to the code in this repository. The
[Privacy page](https://pdf.jakub.page/privacy/) explains all of this for people who don’t read
headers.

## How it’s built

A static site with no server code. Parsing and writing PDFs runs in Web Workers, so a large file
doesn’t freeze the page.

- [Astro](https://astro.build) (static output), TypeScript (strictest), Tailwind CSS.
- [`@cantoo/pdf-lib`](https://github.com/cantoo-scribe/pdf-lib) builds the output,
  [pdf.js](https://github.com/mozilla/pdf.js) draws pages,
  [tesseract.js](https://github.com/naptha/tesseract.js) reads scans. Why these:
  [`docs/pdf-libraries.md`](docs/pdf-libraries.md).
- The code is split into layers that import only through each module’s public `index.ts`;
  ESLint enforces the direction. The map is in [`CLAUDE.md`](CLAUDE.md#architecture).

## How it’s tested

Every pull request has to pass all of these before it can merge to `main`:

- Unit tests (Vitest) for the PDF operations and the page logic.
- A corpus of public PDFs ([`e2e/corpus/`](e2e/corpus/)): every operation runs on each file and
  the output is checked with qpdf and pdf.js.
- End-to-end tests (Playwright) in Chromium, Firefox and WebKit, served with the production
  headers. A test fails on any console error or on any request that leaves the site.
- axe and Lighthouse: accessibility 1, performance and the rest at least 0.95.
- Size budgets for every bundle, the HTML validator, link checks, CodeQL, OSV-Scanner and
  lockfile checks ([`docs/supply-chain.md`](docs/supply-chain.md)).

A daily job checks the live site’s headers, so a hosting setting that weakens them shows up.

## Running your own copy

`npm run build` writes a static site to `dist/`. Any static host can serve it; copy the headers
from [`netlify.toml`](netlify.toml), since the CSP is what keeps files on the device.

## Development

Requires Node ≥ 22.12.

```bash
npm install
npm run dev      # local dev server
npm run verify   # everything CI checks except E2E; run before committing
npm run test:e2e # end-to-end tests against dist/ (build first)
```

Conventions, architecture and the workflow: [`CLAUDE.md`](CLAUDE.md). Decisions and their
reasons: [`docs/decisions.md`](docs/decisions.md). Work still to do: [`BACKLOG.md`](BACKLOG.md).

Found a bug or have an idea? [Open an issue](https://github.com/autioch/pdf-tools/issues);
[`CONTRIBUTING.md`](CONTRIBUTING.md) says what helps.
Security problems: [`SECURITY.md`](SECURITY.md).

## License

[MIT](LICENSE). The open-source projects it uses are listed with their licenses at
[/licenses.txt](https://pdf.jakub.page/licenses.txt).
