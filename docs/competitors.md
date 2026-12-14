# Competitors

Who else does this job and how this site compares, behind the positioning (D25 in
[decisions.md](decisions.md)). Facts about other projects come from their repositories and their
own pages; claims nobody can check are marked as such.

## The field

"Files never leave your device" is a common claim, not a niche. Five groups:

- **Open-source suites that run in the browser.** BentoPDF (below) is the big one. PDFCraft
  (Next.js, pdf-lib, pdf.js, tesseract.js, about 80 tools, said to be MIT), Local PDF Tools
  (AGPL-3.0) and iHatePDF (React, PWA) are smaller.
- **Closed sites that say they run in the browser.** Dozens, many made for search traffic:
  NoUploadPdf, TinyPDF.tools (free tier capped at 10 files a batch), PDFRover, PDFMergely
  (68 tools), PaperKnife, LocallyPDF, GuardPDF, PDF Toolbox, PaperPilot (Rust and WebAssembly),
  BreezePDF (paid, 30+ tools), Haven PDF, PixoPDF, CertaDoc. Without source or a strict CSP their
  claim can only be checked in the Network tab, one session at a time.
- **Editors in the browser.** SimplePDF fills forms and signs, client-side; free for
  individuals, paid embedding for companies. A different job: this site doesn't write on PDFs
  ([decisions.md](decisions.md)).
- **Upload-based sites.** iLovePDF, Smallpdf, Sejda, Xodo and PDF24's online tools process files
  on their servers and ration free use. PDF24 keeps files local only in its Windows desktop app.
- **Self-hosted and built in.** Stirling PDF runs on the user's own server (Java, Docker).
  Browsers' viewers, macOS Preview and desktop apps keep files local but cover only part of
  the job.

## BentoPDF and this site

| | BentoPDF | This site |
| --- | --- | --- |
| Scope | 100+ tools, one page each: organize, edit, annotate, convert to and from Office, EPUB and more, PDF/A, digital signatures | One page, about 20 options: organize, shrink, protect, OCR, compare, flatten, text; no editing or Office output, by choice |
| Licence | AGPL-3.0, or a commercial licence for USD 79 | MIT |
| Code loaded from elsewhere | By default WebAssembly engines (PyMuPDF, Ghostscript, CoherentPDF) and tesseract.js from jsDelivr; self-hosters can serve them locally | None: everything, OCR included, from the site itself |
| What the CSP allows (their `vercel.json`) | `connect-src` to api.github.com, cdn.jsdelivr.net, fonts.gstatic.com, rawcdn.githack.com and their CORS proxy on workers.dev; `script-src` with `'unsafe-eval'`, `blob:` and jsDelivr; `style-src 'unsafe-inline'` and Google Fonts; images from any HTTPS host | `connect-src 'self'`, no `'unsafe-inline'` or `'unsafe-eval'`, no outside host anywhere |
| Requests that aren't files | A GitHub star counter on every page load; certificate lookups through their proxy for digital signatures | None |
| Privacy claim | "guaranteeing 100% privacy" | The CSP and how to check it; no "100%" (D21) |
| Money | GitHub Sponsors, Ko-fi, company sponsors, logo ads on the home page (from USD 129 a month, "no tracking"), commercial licences, paid engines (Hyper Compress, Kura, from USD 99 a year) | None |
| Languages | 13 | English |
| Offline | Service worker; an air-gapped bundle for self-hosting | Service worker; installable; OCR languages kept for offline use |
| Self-hosting | Docker images, static builds, guides, custom branding, tools can be turned off | A static build any host can serve; no guide |
| Tests | About 80 unit test files, one of them for CSP headers | Unit tests, E2E in three browsers, a public-file corpus checked with qpdf and pdf.js, axe and Lighthouse in CI |
| Accessibility | Not stated | axe and Lighthouse accessibility checks in CI; screen-reader tags kept in output (D24) |
| Reach | Universities and public offices run their own copies (Cornell, Heidelberg, a US county); covered by heise and It's FOSS; Discord | Not announced |

The CSP column is from the repository's `vercel.json`; the live bentopdf.com could differ.
Allowing a host is not sending files to it: BentoPDF's privacy claim is credible in practice. The
difference is who guarantees it. Here the browser enforces it for every visitor; there the
visitor trusts that the code, the CDN and the proxy behave.

## What follows for positioning

- Running in the browser is table stakes; scope is lost to BentoPDF by a factor of five.
- What holds up against the whole field: a guarantee the browser enforces and anyone can read
  in one header; no code from anyone else; MIT; output checked against a corpus; accessible
  output; one page instead of a hundred; claims no larger than the code.
- MIT and zero outside hosts suit organizations that host their own copy, the users BentoPDF
  already has, without AGPL duties or a licence fee. There is no self-hosting guide (D32).
- BentoPDF's logo ads without tracking show that sponsorship can fit a no-tracking promise;
  they also put an advertiser on the page, which D27 rules out.
