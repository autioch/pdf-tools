# Backlog

Ideas and planned work. Within each section, items are roughly in priority order. Move an item to
a PR when work starts; delete it when merged. Priorities: **P1** needed for a site people can
trust, **P2** makes it complete and polished, **P3** nice to have.

## Security

PDFs can be hostile even though the site isn't: they can carry JavaScript, launch actions,
embedded files, forms that submit to remote URLs, links, or be crafted to exhaust memory.

- **P1 Strip active content from output.** When merging, `copyPages` can carry over page-level
  actions and annotations (JavaScript, `/Launch`, `/SubmitForm`, `/URI`, embedded files). Decide
  per type: remove JavaScript/launch/embedded files by default, keep plain links. Add unit tests
  with hostile fixtures built in code.
- **P1 Tell the user what was found.** If an input had JavaScript or embedded files, say so in the
  file row ("Had scripts, removed") so the result is never a surprise.
- **P1 Resource limits.** Cap file size and total pages, catch out-of-memory in the worker, show a
  friendly error instead of a frozen tab. Test with a deliberately huge/deeply nested PDF.
- **P2 Rendering safety (when thumbnails arrive).** Render only in a worker, scripting disabled,
  no eval (`isEvalSupported: false` for pdf.js), fonts and images from the file only.
- **P2 Headers review.** Add `Strict-Transport-Security` (with preload once stable),
  `Cross-Origin-Resource-Policy: same-origin`, consider COEP; check with securityheaders.com and
  Mozilla Observatory, aim for A+.
- **P2 Protect the contact email from scrapers** if an email address is ever shown (build-time
  obfuscation, revealed on click; no third-party services). Today contact is via GitHub issues.
- **P2 `/.well-known/security.txt`** with a contact for reporting vulnerabilities.
- **P2 Supply chain.** Dependabot/Renovate for npm and GitHub Actions, `npm audit` in CI, pin
  Actions to commit SHAs, keep dependencies minimal.

## Content pages

All text follows the `english-copy` skill. Claims about PDF history or law need real sources.

- **P1 Privacy page.** What happens to files (nothing leaves the browser, enforced by CSP), what
  the hosting provider sees (Netlify request logs: IP, user agent, URL; no file contents), no
  cookies, no analytics, no local storage (or exactly what is stored, once PWA/settings exist).
  Honest and specific; dated "last updated".
- **P1 About page.** Who makes it and why, how it works in plain words, that it's free with no
  ads, what it doesn't do.
- **P1 "Check it yourself" section** (on About or Privacy): how to verify nothing is uploaded
  (DevTools Network tab, try it offline after loading, link to the source code).
- **P2 Tips and guides.** How to remove a password you know (browser print-to-PDF, Preview on
  macOS, other offline tools) and a clear note that we don't help break passwords you don't
  own; shrinking PDFs; scanning to PDF; merging on a phone.
- **P2 PDF facts page.** History (Adobe, 1993, ISO 32000), what's inside a PDF, why PDFs can
  contain scripts, PDF/A for archiving. Sourced.
- **P2 FAQ.** Is it really free? Is there a file limit? Why can't I merge password-protected
  files? Does it work offline? Which browsers?
- **P2 Licences / credits page.** Third-party licences (pdf-lib is MIT and requires the notice),
  the site's own licence.
- **P3 Changelog / what's new**, generated from merged PRs.

## Trust and transparency

- **P2 Site name and identity.** "PDF Tools" is generic; consider a short, memorable name and a
  simple logo. Consistent favicon, header and social image.
- **P3 Status of browser support** stated on the FAQ, with feature detection and a friendly
  message for unsupported browsers.

## Design

- **P2 Redesign.** A deliberate visual identity once the tool set and content pages exist:
  name/logo (see Trust), typography, colour, layout for several tools, empty states, motion.
  Start with a short brief (mood, references, what to keep) before any code.

## Site basics

- **P1 Navigation**: header/footer links to tools, About, Privacy, Tips.
- **P1 404 page** in the same style.
- **P1 `<noscript>` message** explaining that the tool needs JavaScript (and why that's still
  private).
- **P2 SEO**: sitemap (`@astrojs/sitemap`), structured data (`WebApplication`), Open Graph image,
  per-page titles and descriptions.
- **P2 Icons and manifest**: `apple-touch-icon`, PNG fallbacks, web manifest (shared with PWA).
- **P3 Polish version** (i18n) once the English content settles.

## Features

- **P1 Drag & drop reordering** of files in the merge list (keep the up/down buttons for keyboard
  and screen-reader users). Must work with touch on phones.
- **P2 Progress and cancel** for long merges (per-file progress from the worker, a Cancel button
  that terminates the worker).
- **P2 First-page thumbnail** for each file. Needs a renderer (pdf-lib can't render): evaluate
  pdf.js vs. alternatives; render in a worker / OffscreenCanvas; respect the CSP and the
  rendering-safety item above.
- **P2 PWA / offline**: installable, service worker precaching all assets (e.g.
  `@vite-pwa/astro`), manifest, icons. Check the CSP (`worker-src`, `manifest-src`).
- **P2 Reduce file size** (compression/optimisation): recompress images, strip unused objects and
  metadata. Research what's achievable fully client-side (WASM builds of qpdf/Ghostscript vs.
  JS-only), plus licensing (Ghostscript is AGPL).
- **P2 Remove embedded fonts.** Option to drop or subset embedded fonts to shrink the file; show
  per-font sizes first (the size breakdown already counts fonts). Warn that text may look
  different where the font isn't installed; never drop fonts from PDF/A files without saying so.
- **P2 Keep bookmarks and form fields when merging.** pdf-lib's `copyPages` drops outlines and
  breaks AcroForm fields; rebuild the outline tree and merge field trees.
- **P1 Choose pages per file when merging.** Each file has a choice: "All pages" (default) or
  "Selected pages", where the user types ranges ("1–3, 7") or toggles pages. Merge uses only
  the selected pages, in file order. Works with keyboard; page thumbnails later (see research).
- **P2 Split a PDF.** One file in, several out: every page, every N pages, or custom ranges.
  Output as separate downloads or a ZIP (zip built in the browser).
- **P2 Extract pages.** Pick pages from one file and save them as a new PDF (shares the page
  picker with merge and split).
- **P2 Delete pages.** Remove chosen pages from one file and save the rest (the inverse of
  extract; same page picker).
- **P2 OCR (make scans searchable).** Recognise text on scanned pages and add an invisible text
  layer, so the PDF can be searched and copied from. Fully in the browser (e.g. tesseract.js,
  WASM); language data must be self-hosted (CSP) and cached for offline use; heavy, so lazy-load
  and run in a worker with progress. Note: OCR by itself makes the file slightly _bigger_; the
  big size win for scans comes from recompressing the page images (black-and-white/JBIG2 or
  well-tuned JPEG), which pairs naturally with OCR (as ocrmypdf does). Plan them as one
  "Optimise scans" option on top of "Reduce file size".
- **P3 More tools**: rotate, reorder/delete pages, images to PDF.

## Quality

- **P1 Accessibility checks in E2E** (axe-core via `@axe-core/playwright`) on every page; an
  accessibility statement once the site has content pages.
- **P2 Cross-browser E2E**: add Firefox and WebKit projects to Playwright.
- **P2 Lighthouse CI** on deploy previews with budgets for performance, accessibility, best
  practices and SEO.
- **P2 Mobile pass**: file picker on iOS/Android, touch targets ≥ 44 px, layout at 320 px.
- **P3 Visual regression** screenshots for key states (empty, list, error, done; light and dark).

## Research

- **PDF library choice.** `pdf-lib` is unmaintained since 2022. Compare: the maintained fork
  `@cantoo/pdf-lib`, WASM builds of qpdf / MuPDF / PDFium, other JS libraries. Criteria:
  maintenance, bundle size (worker budget 200 KB gzip), dependencies, licence, encrypted PDF
  support, rendering ability, control over active content (security section). Fallback: write
  our own minimal implementation for the operations we need — many libraries are thin layers
  over smaller packages anyway. Keep `src/lib/pdf` as the only adapter so the swap stays local.

## Later (when there is more than one tool)

- Separate page per tool (`/merge`, …) with the home page listing tools.
