# Fresh-eyes review (X3)

What the site does, seen by people who meet it for the first time. Names, wording and page copy
are left out on purpose (D7 and [v2-design.md](v2-design.md) deal with them); this is about function, structure and flow.
Input for the redesign brief (D7) and the redesign (X1). Items that came out of it are in
`BACKLOG.md`.

Method: the production build served with the production headers, walked with Playwright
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

## What kind of thing it is

The page is titled for one job, merging, and does six kinds of work. Sorted by what each
feature does to the files, not by what it is called:

| Kind of work | Features | A site built only for this would be called |
| --- | --- | --- |
| Put pages together and take them apart | merge, split, pick and order pages, turn pages, drop blank pages, duplicate a file's card | an organizer |
| Change the format | images in; pages out as images; text out; page size (A4, Letter) | a converter, but only between PDF, images and text |
| Finish the result | make smaller, margins and trim, flatten, title and author | an optimizer or "PDF tools" |
| Add on top of pages | page numbers, watermark, signature or stamp picture | an annotator; to most people, editing |
| Lock and unlock | open with a password, set one, keep or drop owner limits | a protector or unlocker |
| Look inside | file facts, the report after saving, compare, blank-page check, OCR to make text searchable | an inspector; nobody calls a site this |

Against the usual categories:

- **Merge tool**: true of one output mode in five and of the default. The name undersells the
  page by the most.
- **Converter**: partly. Images to PDF and PDF to images or text are conversions; Office formats
  are refused on purpose ([not-supported.md](not-supported.md)). Calling it a converter invites "Word to PDF".
- **Editor**: no, by decision: it doesn't change what is on a page. But page numbers, a
  watermark and a stamp put things on pages, and a visitor will call that editing. The line the
  decision draws (adds on top, changes nothing underneath) is real and invisible from outside.
- **Toolkit or suite** (iLovePDF, Smallpdf, BentoPDF): close in breadth, different in shape. A
  suite is a menu of separate tools, one page each; this is one page where every job is a
  switch on the same run. Breadth is about a fifth of BentoPDF's.
- **App**: it installs, runs offline, keeps OCR languages and opens in its own window, so it
  behaves like an app. It doesn't act like one where it counts for that: the installed app can't
  open a PDF from the file manager ("Open with") or take one from the phone's share sheet, and it
  remembers nothing between visits (by design, no storage).
- **What it is, by shape**: one workbench with a fixed path. Files in, choose pages, choose what
  to make, set finishing options, get one result, read what is in it. The nearest thing is a
  command-line tool such as qpdf or pdftk: one command, many switches, one output.

How each visitor below sees it:

| Visitor | What they think it is | What they then expect | Where the page differs |
| --- | --- | --- | --- |
| Someone with a task | a "merge PDF" site, because the page says so; or one of the "PDF tools" sites they found by searching for their task | their task named on the first screen, as in a suite's menu | other tasks show only after a file is added, as options below the list |
| A developer | a client-side PDF app; "pdftk in the browser", or BentoPDF on one page | to judge it by breadth against BentoPDF, and by the trust model | wins on trust, loses on breadth; the one-page shape is a choice they won't see stated |
| Someone on a phone | an app, once they find "Install" | open or share a PDF into it from another app | no share target or file handler; it starts empty each time |
| Someone at work with confidential files | a program their IT can approve, like the PDF24 desktop app or Acrobat | a version, a stable feature list, a way to run it in-house | no version shown; the self-hosting option isn't stated (D32) |
| A keyboard or screen-reader user | whatever the first heading says | that the heading's job is what the controls do | the heading names one job, the controls do six kinds of work |
| Someone who comes back weekly | an app | their setup kept | nothing is kept, on purpose |

What this means for the name and the brief (D7), without picking words:

- "Merge" as the identity is outgrown. One task word can't cover six kinds of work; the umbrella
  has to be about the shape (everything on one page, files to one result) or the promise (on
  your device), not about one task.
- Visitors arrive with a task word, not a category. Whatever the umbrella, each task (merge,
  split, compress, to JPG, to text, protect, unlock, compare, OCR) needs to be visible and
  reachable by its own name: on the first screen, and for search.
- Avoid "editor" and "converter" as the umbrella: each promises what the site refuses to do
  (writing on pages, Office formats).
- "Toolkit" or "tools" matches the visitors' words and the competitors', but promises a menu.
  If the page stays one workbench, the redesign has to make the menu feeling come from the
  first screen (the jobs listed as starting points), not from separate pages.
- If it presents itself as an app, a way to repeat a setup without storing it would back that
  up; opening files from the system (file handler, share target) is ruled out (D35).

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

## People who judge it rather than use it

The site is a portfolio first (D27), so some readers never add a file. Each comes in through a
different door, which is why the README, the trust pages and the footer matter as much as the
tool (D36).

| Who | What they think it is | Where they start | What they look for |
| --- | --- | --- | --- |
| A recruiter | the maintainer's project | the site, for half a minute | whether it looks finished; they see only the empty page |
| A tech lead | proof of how the maintainer works | the GitHub repository | the README, the architecture, the tests |
| A sceptic from the launch post (D30) | a claim to disprove | the Privacy page or DevTools | the CSP, the network log, which commit is running |
| A contributor or an organization running its own copy | MIT code | the README | how to build it and which headers it needs |
| Search engines and language models | text | titles, descriptions, `llms.txt` | each task by its own name; one page means one address for all of them |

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
8. **An umbrella that fits six kinds of work**, with each task still named and reachable on its
   own (see "What kind of thing it is").
9. **App or page?** If "app", the installed version should open and receive PDFs from the
   system; if "page", installing stays a footnote.
