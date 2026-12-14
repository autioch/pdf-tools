# Fresh-eyes review (X3)

What the site does, seen by people who meet it for the first time. Names, wording and page copy
are left out on purpose (T3 and T1 deal with them); this is about function, structure and flow.
Input for the redesign brief (D7) and the redesign (X1). Items that came out of it are in
`BACKLOG.md`.

How it was done: the production build served with the production headers, walked with Playwright
in Chromium at 1366×900 and as an iPhone 13, with 1, 2 and 3 PDFs, through every output mode,
the page grid, a merge to the end, keyboard Tab order and the network log. Screenshots aren't
committed; the walk is quick to repeat.

## What the page is now

One page that started as "merge PDFs" and now does more than a dozen jobs:

- Per file: which pages and in what order (all, only, all except, typed order with blank
  pages), a page grid to tick and turn pages, leave out blank pages, duplicate the card, move,
  remove, unlock with a password, read text from scans (OCR), a signature or stamp picture, how
  an image fills its page, how the file splits, and a block of file facts.
- What to save: one PDF, separate PDFs in a ZIP, pages as images, a comparison report, a text
  file.
- For a saved PDF: make smaller (with a level and "keep sharp"), page size, margins (add or trim,
  per side), page numbers, watermark, flatten, password, keep or remove owner limits, title,
  author, file name.
- After saving: a report of what the new file holds.
- Around it: two layouts of the file list (cards, table), the OCR languages for offline use in
  the footer, and ten content pages (about 6,700 words).

With 3 files the page holds 83 form controls and 30 buttons. Reaching the main button takes 40
presses of Tab. The page is 3,230 px tall on a laptop; on the phone it is about 4,900 px, most of
it file facts.

Everything works, and the merge itself is still two steps: drop the files, press the button.
The problems are in how the jobs share one screen.

## 1. Someone with a task

A person who came to do one thing: merge three invoices, take two pages out of a scan, make a
file small enough to email, turn phone photos into a PDF.

What works:

- The merge needs no decisions: drop, press, the file downloads, the status says so.
- One file alone is understood as "edit this file": the button and the hint change to match.
- Images and PDFs mix freely in one list.

What gets in the way:

- **The empty page shows one job.** Before a file is added there is only the drop zone. A
  visitor who came to shrink, split, protect or compare a file sees no sign that the page does
  it, and leaves before trying.
- **The choice that matters most comes last.** "Save as" decides what happens (merge, split,
  images, compare, text) and which options apply, yet it sits under every file card. The visitor
  sets pages and stamps first, then learns what they are making.
- **File facts push the work down.** Every card shows twelve facts and a space chart, always
  open. They answer questions few visitors have ("Made with", "Modified", "Structure & other"),
  and with three files they fill two screens between the file names and the button.
- **Per-file and whole-result options look the same.** "Add a signature or stamp" and the page
  choice belong to one file; "Page numbers" and "Password" to the result. Nothing in the layout
  says which is which, and both are open at once.
- **Rare options sit beside common ones.** Title, author, margins in millimeters per side and
  owner limits are shown as often as "Make it smaller".
- **Two layouts of one list.** Cards and Table show the same files with different subsets of
  the controls; choosing between them is a decision the task doesn't need. The table is 3,760 px
  wide inside a 734 px box, so most of its columns need sideways scrolling that nothing hints at.
- **The result report is long for a quick task.** Thirteen lines after every save; the useful
  part for most people is the first two (pages, size) and any warning.

## 2. An experienced developer, checking the claims

Someone who opens DevTools before adding a private file.

What holds up:

- First load: 8 requests, about 150 KB, all from the site. Adding a file loads 3 worker scripts,
  again from the site. Nothing leaves the origin; the CSP says so in one header.
- Source, licence, tests, the corpus check, security reporting and the supply-chain checks are
  all public. Offline works and can be tried with airplane mode.
- The result report doubles as a check of what the file contains.

What raises an eyebrow:

- **A warning in the console.** Adding the first file logs pdf.js's "Setting up fake worker."
  It is expected (pdf.js runs inside the site's own worker), but to someone looking for
  something wrong it reads like a fallback or a bug.
- **No way to tell which code is running.** The page shows no version or commit. A sceptic who
  reads the source on GitHub can't match it to what Netlify serves.
- **A claim the decisions forbid.** The header badge says "100%", which D21 rules out. (Copy,
  but it is a claim, so it belongs here.)

## 3. Someone on a phone

The same visitor with photos or an emailed PDF on a phone.

- The merge path is the same as on a laptop: pick photos or PDFs, press the button.
- Each file card is a long column of facts; with three files the button is several screens
  down, and the "Save as" choice with it.

## 4. Someone at work with confidential files

An HR person, an accountant, a lawyer or an office clerk who may only use tools their IT
allows.

- The facts they need exist: nothing is uploaded, it works offline, it installs as an app, the
  Privacy page explains how to check.
- What their IT asks next has no answer on the site: which version this is, whether it changed
  since they checked it, and that an organization may run its own copy (rejected as a guide,
  D32, but the possibility itself isn't stated).

## 5. Someone using the keyboard or a screen reader

Covered by axe and Lighthouse today, and by Q13 after the redesign. One finding from this walk:
40 Tab stops to the main button with 3 files, more with each file, because every card's
controls are open. A layout that folds per-file options away helps this visitor more than any
other.

## 6. Someone who comes back every week

The same job every Monday (e.g. merge and shrink reports). Settings reset on each visit, as they
must with no storage (privacy). The cost is small for a merge and larger for a setup with
margins, numbers and a watermark. Not a change to make, but the redesign shouldn't make setup
any longer.

## The content pages

Ten pages: About, Privacy, How it works (15 sections, one per job), FAQ, Tips, PDF facts, Not
supported, Changelog, Terms, Licenses. About repeats short versions of How it works and Not
supported. The footer lists eleven links with equal weight. For the visitor they fall into three
groups: help with a task (How it works, FAQ, Tips), trust (Privacy, Terms, Not supported,
Licenses, Changelog, source code) and background (About, PDF facts). The redesign can show them
that way.

## What follows for the brief (D7) and the redesign (X1)

Not decisions, the questions the findings raise:

1. **Start from the job.** Ask "what do you want to make?" first (one PDF, split, images,
   smaller, compare, text), on the empty page too, and show only what that job uses.
2. **Fold what is rare.** File facts behind a per-file "Details"; title, author, margins and
   limits behind "More options", with a one-line summary of what is set.
3. **Separate per-file from whole-result.** Per-file choices inside the card, result options in
   one block next to the button.
4. **One list layout**, compact enough for ten files, with the page grid and per-file options
   opening inside it.
5. **Keep the button in reach**: an action bar with the summary ("3 files · 16 pages → one PDF")
   that stays on screen.
6. **Short report by default**: pages, size and warnings, with the rest one click away.
7. **Content pages in three groups** (help, trust, background) instead of eleven equal links.
