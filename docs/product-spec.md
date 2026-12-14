# Product specification

What the product does, for whom and within which limits. It says what, never how: no screen,
layout, order, control or wording is given or implied, and none of the current site is
described. A designer should be able to start from this file alone. Names of settings are
working names for this document, not labels.

Decisions behind the rules here: [decisions.md](decisions.md). Work still to do:
`BACKLOG.md`. A shorter summary for machines: `public/llms.txt`.

## The product

A free web tool for everyday PDF work: putting files together, taking them apart, making them
smaller, turning images into PDFs and PDFs into images or text, and a few finishing touches.
All the work happens on the visitor's own device, inside the browser. No file is ever sent
anywhere, and the browser itself enforces that.

It is a one-person, open-source project, and also the maintainer's portfolio: people judge the
maintainer by it.

## Principles

Every design choice serves these five (D25). They are requirements, not slogans; the wording on
the site is the designer's and the copywriter's to choose, within the limits under Claims.

- **Free.** No cost and no account, however often it is used.
- **Private.** Files never leave the device.
- **Offline.** Works without internet once loaded.
- **Simple.** Add files, choose, save one result. The maintainer prefers everything in one
  place; whether that means one screen is open (see Open questions).
- **Starts at once.** Nothing to upload, so no waiting before the work starts.

## People

| Who | What they come for | What matters to them |
| --- | --- | --- |
| Someone with a task | one job, now: merge three invoices, make a file small enough to email | seeing at once that their job is done here; few decisions; the result in seconds |
| Someone on a phone | photos or an emailed PDF to sort out | one-handed use, small screen, files from the phone's picker |
| Someone at work with confidential files | a tool their IT can approve | that nothing is uploaded, and proof of it; which version runs |
| A keyboard or screen-reader user | the same jobs | every step reachable and announced; short paths to the main action |
| Someone who comes back every week | the same routine, such as merge and shrink the Monday reports | a short path for a repeated setup; nothing is remembered between visits |
| A sceptic (developer, privacy community) | to test the privacy claim | how to verify it; the source; which code is running |
| A recruiter | to judge the maintainer's work in half a minute | that it looks finished and cared for; they won't add a file |
| A tech lead | to judge how the maintainer works | the code and the docs on GitHub; the site's quality as a sign of it |

Visitors arrive with a task word ("merge PDF", "compress PDF", "JPG to PDF"), not with a
category. Each job below needs to be findable by its own name, by people and by search engines.

## Jobs

Frequency is an assumption: the maintainer's own use, and the jobs competing sites put first.
There is no usage data, and the site collects none (D29).

| Job | What goes in | What comes out | Frequency |
| --- | --- | --- | --- |
| Merge | 2 or more PDFs or images, in an order | one PDF | key |
| Make smaller | 1 or more PDFs | the same, smaller | key |
| Images to PDF | 1 or more images | one PDF | high |
| Choose, remove and reorder pages | 1 PDF | one PDF with the chosen pages | high |
| Split | 1 or more PDFs | a ZIP archive of several PDFs | high |
| Turn pages | 1 PDF | one PDF with pages turned | medium |
| Pages to images | 1 or more PDFs | one image, or several in a ZIP | medium |
| Unlock | a password-protected PDF and its password | the PDF without the password | medium |
| Protect | 1 or more PDFs | a PDF that needs a password to open | medium |
| Place a signature image | a PDF and a picture of a signature, initials or a stamp | the PDF with the image on chosen pages | medium |
| Make scans searchable (OCR) | scanned PDFs or photos of pages | a PDF whose text can be searched and copied | medium |
| Save as text | 1 or more PDFs | one plain-text file | low |
| Compare | 2 or more PDFs | a PDF report of the pages that differ | low |
| Page numbers, watermark | 1 or more PDFs | the PDF with numbers or a text mark on the pages | low |
| Margins, trim, page size, flattening, title and author | 1 or more PDFs | the PDF, adjusted | low |
| Look inside a file | 1 PDF | facts about it; nothing saved | low |

Jobs combine: one run can merge three files, keep pages 1–3 of the second, turn one page, add
page numbers, make the result smaller and protect it. Any such combination has to stay
possible; the jobs above are the reasons people start, not separate products.

## Inputs

- **Accepted**: PDF; images as JPEG, PNG, WebP, GIF, BMP and TIFF (every page of a multi-page
  TIFF); HEIC and AVIF where the browser can read them. PDFs and images mix freely in one run.
- **Recognized and refused with advice**: Word, Excel and PowerPoint files (the visitor is told
  how to save them as PDF in the program that made them). Anything else is refused as not a
  PDF or image.
- **Type is detected from the file's content**, not its name.
- **Limits**: a single file over 1 GB is not read. Above 300 MB in total the visitor is warned
  that the device may run out of memory; the run is still allowed.
- **Number of files**: no limit; ten files is an ordinary case, forty a realistic one.
- **The same file can be used more than once**, with different settings each time (for example
  pages 1–2 at the start and page 9 at the end).
- **Password-protected PDFs** need their password before anything else can be done with them. A
  wrong password can be retried. A PDF whose owner set limits (printing, copying) but no open
  password opens without asking.
- **Images** become pages. Each image is either centered on A4 with a margin around it, or
  gets a page matching the image's own dimensions.

## Settings

Each setting belongs either to one file (it can differ between files) or to the result (one
value for the whole run). Which jobs use a setting is part of its meaning. Defaults are the
values a run starts with.

### Per file

| Setting | Values | Default | Used when the result is |
| --- | --- | --- | --- |
| Position in the run | any order | the order added | all |
| Pages | all; only these; all except these. Pages as numbers and ranges | all | all |
| Page order | the file's own order, or the order typed, repeats allowed; a blank page can be inserted anywhere | file order | all |
| Turn | per page: 0°, 90°, 180°, 270° clockwise | none | all |
| Leave out blank pages | on or off, offered only when pages look blank (under 0.02% ink, D23) | off | all |
| Image placement | centered on A4 with a margin; page matching the image | A4 | all (images only) |
| Read text (OCR) | off, or one language: English, French, German, Polish, Spanish | off; offered for files that look scanned, or for any file when saving text | a PDF, a ZIP of PDFs, text |
| Signature image | an image (PNG or JPEG); which pages: last, first, all, or a page number; spot: bottom right, bottom left, bottom center, top right; width as a share of the page; remove the white background | none; last page, bottom right, a quarter of the page wide | a PDF, a ZIP of PDFs |
| Split into | every page; every N pages; page ranges (one PDF per range) | every page, N = 2 | a ZIP of PDFs |

Removing a file and duplicating a file with its settings are actions on a file, not settings.

### For the result

| Setting | Values | Default | Used when the result is |
| --- | --- | --- | --- |
| Kind of result | one PDF; a ZIP archive of PDFs; images; comparison report; text file | one PDF | — |
| Make smaller | off; for screens (photos at 150 dpi); smallest (100 dpi) | off | a PDF, a ZIP of PDFs |
| Keep diagrams sharp | on or off: images with few colors stay lossless (D19) | on | when making smaller |
| Page size | as they are; every page fitted to A4; to Letter | as they are | a PDF, a ZIP of PDFs |
| Margins | off; a white border around the content (content shrinks, page keeps its size); trim the edges. In mm, one value or each side, up to 100 mm | off; 10 mm | a PDF, a ZIP of PDFs |
| Page numbers | off; bottom center; bottom right; top right | off | a PDF, a ZIP of PDFs |
| Watermark | off, or a text; across the page or along the bottom; light, medium or strong | off; across, medium | a PDF, a ZIP of PDFs |
| Flatten | on or off: filled fields, comments and stamps become part of the page; links stay | off | a PDF, a ZIP of PDFs |
| Password | off, or a password (AES-256); in a ZIP every PDF gets it | off | a PDF, a ZIP of PDFs |
| Remove owner limits | on or off, offered only when a file carries owner permissions (print, copy, modify) | off: limits are kept (D10) | a PDF, a ZIP of PDFs |
| Title, author | text | title: the result's file name; no author | a PDF, a ZIP of PDFs |
| Image format | JPEG; PNG | JPEG | images |
| Image resolution | 72, 150 or 300 dpi | 150 | images |
| File name | text | from the only file's name with a suffix, or a generic name | all |

Rules between settings:

- Settings that only make sense for a PDF don't apply to images, the comparison report or text,
  and must not look as if they do.
- A file's page choice applies before splitting, turning, stamping and reading text.
- "First" and "last" page for a signature mean the first and last page this file contributes to
  the result, after its page choice.
- A typed page list, range list, margin or split size can be invalid (no such page, not a
  number, too wide). The run can't start until it is fixed, and the visitor is told what is
  wrong and where.
- Changing anything after a result was saved makes that result out of date; it isn't changed or
  saved again on its own.

## What the product does without asking

- Removes JavaScript, launch actions, form-submit actions and embedded files (D9). Web links
  stay. There is no setting for this; the visitor is told when a file had them.
- Keeps bookmarks and form fields. Keeps the tags screen readers use only when every file has
  them, and the document language when the files agree (D24).
- Copies pages as they are: text and drawings are not re-rendered, so nothing loses quality
  unless the visitor asks for a smaller file.
- Warns that digital signatures don't survive any change.
- Checks every PDF and image as it is added: whether it opens, needs a password, looks scanned,
  has blank-looking pages, carries owner limits, scripts, attachments or tags.
- Estimates the result's size and how much making it smaller could help, judged by how much of
  it is images.

## What the visitor needs to know

The product must be able to tell the visitor the following. Where, when and in what form is
for the design to decide.

- **Before a run**: what the result will be (kind, number of files and pages); whether anything
  blocks the run, for which file, and how to fix it; the estimated size.
- **About each file**: that it was read, or why not; its pages (as page pictures, so pages can
  be checked and chosen by sight); for those who ask: page count and sizes, version, title,
  author, the program that made it, dates, tags and language, fonts, images, owner limits, and
  what takes up its space (images, fonts, text and drawings, attachments, metadata, other).
- **During a run**: progress, by file and page; the first use of text recognition downloads
  about 1 MB plus 0.7–3 MB per language, and says so. A run can be stopped.
- **After a run**: that the file was saved and its name; size before and after when making
  smaller; whether it needs a password; whether owner limits were kept; signatures that were
  lost; what the safety steps left out. Then, for those who want it, a report read back from the saved file:
  pages, size, fonts (and any not carried in the file), pages with searchable text, form fields,
  links, bookmarks, tags and language, password and limits.
- **When comparing**: for each file against the first, page by page, whether the text differs
  and whether the pages look different; the report puts each differing page side by side
  with its counterpart from the reference file, changes marked.
- **Errors**: what went wrong, with which file, and what to do next. Never a bare "error".

## States

- **Empty**: no files yet. It is the only state a recruiter, a sceptic and most search visitors
  see, and the moment a visitor with a task decides whether their job is done here.
- **Checking**: files are being read; some may be ready, some still checking, some failed or
  waiting for a password.
- **Ready**: files are in, settings can change, the run can start (or is blocked, with a
  reason).
- **Working**: a run is in progress and can be stopped.
- **Done**: the result is saved; the visitor can change settings and save again, add files, or
  start over.
- **Stopped** and **failed**, each with what to do next.
- **Offline**: once loaded, everything works without a connection, text recognition included
  for languages already downloaded. The visitor can keep all languages for offline use ahead of
  time.
- **Installed**: the site can be installed as an app on desktop and phone and then runs
  in a separate app window. Installation is offered where the browser supports it.
- **Without JavaScript**: the tool can't work; the visitor is told so and can still read the
  content pages.

Nothing is remembered between visits: no files, settings or history (no storage, by design).

## Content pages

Separate from the tool, in three groups by purpose:

- **Help with a task**: how each job works and its limits; answers to common questions; tips.
- **Trust**: privacy (what happens to files, and how to check it yourself: the network log,
  airplane mode, the security header); what the product doesn't do, and why; terms; the
  licences of the open-source parts; the changelog; the source code.
- **Background**: who made it and why; facts about the PDF format.

Every page should also say which version of the code is running (the commit it was built
from) and link to the source.

## Constraints

Requirements the design has to meet. They come from the privacy promise, from quality gates the
project already passes, and from the maintainer.

- **Nothing from other servers.** No fonts, scripts, images, icons or styles loaded from
  anywhere but the site itself. A font has to be under a licence that allows serving it from
  the site, and it counts against the page weight.
- **Light and fast.** The empty tool loads in a fraction of a second on a mid-range phone.
  Today the whole first load is about 150 KB; heavier parts load only when a job needs them.
  Performance in Lighthouse at least 0.95.
- **Accessible.** WCAG 2.2 AA at least; Lighthouse accessibility 1; every action by keyboard,
  with visible focus and a short path to the main action; every change of state announced to
  screen readers; works at 200% zoom and from a 360 px wide screen up.
- **Phone and desktop alike.** No feature is desktop-only. Touch targets at least 44 px.
- **No pop-ups for consent, no tracking, no ads, no account.** There is nothing to consent to.
- **English only** (D31).
- **Long and unusual input**: file names of 100+ characters, 40 files, files of 1,000 pages,
  page lists like `1–3, 7, blank, 9–12`.
- **Claims**: only what the code guarantees. No "100%", no "secure", no "instant", no numbers
  that aren't measured (D21).

## Out of scope

Rejected on purpose, with the reasons on the site's "what it doesn't do" page:

- Converting Word, Excel, PowerPoint, web pages or emails to PDF, or a PDF to them. Text output
  only.
- Editing text on a page, typing notes, drawing, highlighting, filling in forms, redacting.
- Digital signatures with a certificate, signing services, drawn signatures.
- Opening a PDF without its password.
- Splitting by a word, by file size or by bookmarks.
- SVG input; files over 1 GB.
- PDF/A or PDF/UA promises, fast web view, JPEG 2000 or JBIG2 output.
- AI features, tools for AI agents, an API, an upload endpoint.
- Opening files from the operating system's "Open with" or share menu (D35).
- Accounts, storage, sync, analytics, ads, a paid version.

## Open questions

What writing this specification turned up. Listed, not decided: each needs the maintainer's
answer, and a "yes" becomes a backlog item.

Layout and identity:

1. **One screen or several.** The maintainer prefers one place for everything. Separate entry
   points per job (each findable by its name) are compatible with that or not, depending on the
   design.
2. **Light theme only**, as now, or a dark one too. Today it is a convention, not a
   requirement.
3. **App or page.** It installs and works offline, but doesn't remember anything and can't open
   files from the system. How much should it present itself as an app?

Jobs the analysis suggests are missing or hard:

4. **Interleave two files**: a double-sided paper scanned as fronts and backs (one file with
   the odd pages, one with the even ones in reverse). Today pages can be reordered only within
   one file.
5. **Reorder pages by moving them**, across files too. Rejected earlier because typing an order
   can express repeats; a design may solve both.
6. **Same job on many files, each kept separate** ("make these five files smaller, keep them
   apart"). Possible today only by splitting each file into one part; not offered as a job.
7. **Make smaller to a target** ("under 10 MB for this email form"), instead of a level.
8. **Turn every page at once**, instead of page by page.
9. **A bookmark per merged file**, named after it.
10. **Sort files** by name or date, for runs of many files.
11. **Repeat a setup** without storage: for example a link or a small file that holds the
    settings and nothing about the files.
12. **See the result before saving** it, page by page.
13. **Grayscale**, **extract images from a PDF** and **pages per sheet** (2-up, booklet) are
    common on competing sites and not here, nor rejected.
