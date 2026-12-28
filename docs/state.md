# Where the project stands

A snapshot of the product, the promise and the project around them, for planning the steps
after the feature set. Gaps against outside standards: [audit.md](audit.md). Choices only the
maintainer can make: [strategy.md](strategy.md). Work: `BACKLOG.md`.

## The product

A single page at `pdf.jakub.page` that merges, splits, picks, rotates, shrinks, compares,
protects and OCRs PDFs and images, entirely in the visitor's browser. The full list of what it
does is `public/llms.txt`; what it refuses to do, with reasons, is [not-supported.md](not-supported.md). The feature
set is closed: new work is identity, design, reach and upkeep, not tools.

Routes: the tool (`/`) and nine content pages (About, Privacy, How it works, FAQ, Tips, PDF
facts, Not supported, Changelog, 404), plus `/licenses.txt`, `/llms.txt`,
`/.well-known/security.txt`, a sitemap and a web app manifest. The site installs as an app and
works offline, OCR languages included once downloaded.

Who it is for: anyone who needs to put PDFs together or take them apart and doesn't want to
upload them; the sceptical reader is the IT person who checks. It was built for the maintainer's
own use first (`/about/`).

## The promise and what enforces it

| Promise (where it's stated)                     | What makes it true                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Files never leave the device (Privacy, About)   | CSP `connect-src 'self'` in `netlify.toml`; E2E fails on any request leaving the origin              |
| No third-party code (Privacy)                   | CSP `default-src 'self'`, no `'unsafe-inline'`; everything self-hosted, OCR included                 |
| No cookies, storage, analytics, ads (Privacy)   | No code for them; CSP would block outside trackers; the service worker caches site files only        |
| Works offline (Privacy, How it works)           | Service worker; `e2e/offline.spec.ts`                                                                |
| Free, as often as you like, no accounts (About) | Static hosting, no server code; D21 in [decisions.md](decisions.md) limits claims to what code does  |
| Correct output (How it works)                   | Every operation runs on the public corpus and is checked with qpdf and pdf.js (`corpus.test.ts`)     |
| Accessible                                      | axe in `e2e/a11y.spec.ts`, Lighthouse accessibility 1 in CI, tags kept in output (D24)               |
| Anyone can check                                | MIT source on GitHub; the Privacy page explains the Network-tab and airplane-mode tests              |

What the promise rests on outside the code: the GitHub account (merges to `main`), the Netlify
account (builds and headers; anyone who can deploy can serve different code) and the `jakub.page`
domain. Their security is not visible from the repository ([audit.md](audit.md), Operations).

## Quality gates

- `npm run verify` before every commit; CI repeats it and adds E2E in Chromium, Firefox and
  WebKit, the Nu HTML Checker and Lighthouse (performance ≥ 0.95, accessibility 1). The ruleset
  on `main` requires all of them ([supply-chain.md](supply-chain.md)).
- Supply chain: lockfile sources and signatures, runtime `npm audit`, OSV-Scanner, CodeQL,
  SHA-pinned actions, Dependabot ([supply-chain.md](supply-chain.md)).
- `npm run tidy` reports 0 findings with 22 accepted exceptions, each with a reason.
- Bundles are within budget (`npm run size`). The main thread is the tight one: 27.1 of 28 KB
  gzip, all of it loaded before the first file; X1 splits it.
- Security reports go through GitHub's private advisories (`SECURITY.md`, `security.txt`).

## Process

One maintainer plus an agent. Rules: `CLAUDE.md`; decisions in force:
[decisions.md](decisions.md); work: `BACKLOG.md`; visible changes: `CHANGELOG.md`. Small changes
and `Ready` items merge once CI and the preview pass (D1); features, design and dependencies need
the maintainer's approval first.

## Identity and reach

- Name: "PDF Tools", a placeholder (D7). The domain is a subdomain of the maintainer's personal
  domain.
- The GitHub repository's description reads "Some scripts for manipulating pdf safely"; it has
  no homepage link, no topics and no stars (T6). It has a README for people who judge the
  project, a contributing guide, issue forms and a pull request template.
- The site has not been announced anywhere.
- SEO basics are in place: titles, descriptions, sitemap, structured data, an OG image
  (`e2e/seo.spec.ts`).

## Feedback, numbers and money

- Feedback: GitHub issues only, linked from About and the README. A visitor without a GitHub
  account has no way to reach the maintainer.
- Numbers: none. No analytics of any kind; Netlify's request logs exist but nobody reads them.
- Money: none, and `/about/` says "no ads, no tracking and no paid version". Hosting is Netlify's
  free plan.

## Competitors

Many sites claim to keep files on the device; BentoPDF does it in the open with five times the
tools. Upload-based sites still lead on reach. The comparison: [competitors.md](competitors.md).
