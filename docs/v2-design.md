# V2 design

The layout, look and identity of the second version of the tool page (D37, D38), set by the
maintainer; [product-spec.md](product-spec.md) still says what the product does.

## Layout

Top to bottom on a narrow screen:

1. **Header**: logo, name, menu.
2. **Introduction**: one short sentence.
3. **Result settings**: the kind of result ("Save as": One PDF, the default and not remembered
   between visits; separate PDFs in a ZIP; pages as images; text), the file name, making the file
   smaller and the save button. All four kinds show at once, so the choice is seen before any
   file is added. Options that don't apply to the kind chosen are hidden, not greyed out: images
   and text drop making it smaller, "More settings" and the signature; images add the image type
   and resolution. Separate PDFs put a "Split" part in each file's details, and the line says
   how many PDFs it becomes. The rest opens in "More settings", a part of the panel that
   starts closed: page size, margins, page numbers, watermark, flattening, password and
   restrictions, title and author. While it is closed, one line lists what differs from the
   defaults; a value that stops the save opens it. Whether it was open isn't remembered between
   visits. The options follow the kind of result.
4. **Adding files**: with no files, a large area to click or drop files on. Once files are
   added, the list comes first and the area shrinks to a line below it ("Add more files"), so
   new files land just above where the visitor is looking and nothing scrolls. The whole window
   takes dropped files, not only this area.
5. **Added files**: one line per file: a preview of its first page, its name, its page count,
   moving it and removing it. Its status shows in the line too (being read, can't be used, needs
   a password, with the password field), because hiding it would stop the visitor without
   saying why. The rest opens under the line from its "Details" button, and any number of files
   may have theirs open. Top to bottom: pages (all, only these, all except, in the typed order),
   the page grid once asked for ("Show pages", where pages are ticked and turned), leaving out
   blank pages, how an image fits the page, text recognition for files that look scanned, a
   signature or stamp, duplicating the file, the notes about it (scripts, owner limits,
   signatures), and a closed "About this file" with its excerpt, facts and what takes up space.
   What was chosen there shows after the size in the closed line ("keeping 2 pages · turned"),
   and notes worth reading before saving put a dot on the button and their count in its label.
   The details load the first time they open, so the empty page doesn't carry them.
6. **Footer**: short; links, and text only where it is really needed.

The files come before the result settings on every screen, so the order on screen is the order
they are read and tabbed through (WCAG 1.3.2). From 1024 px wide the result settings sit to the
right of the files, 24rem wide, and stay in view while the list scrolls; when taller than the
window they scroll on their own. Below that, one column: once a file is added and the panel's
save button is out of view, a bar with the same button, and the progress while saving, stays
fixed to the bottom of the screen. It submits the same form, and status messages stay in the
panel, so screen readers hear them once. The drag handle is for mouse and touch only; from the
keyboard the up and down buttons move a file.

**Menu**: Privacy, About, so it fits on one line beside the name on a phone. **Footer**: Help, How
it works, FAQ, PDF facts, Terms, licences, reporting a problem. About holds what the site doesn't
do and the technical details: the source code, the build and the changelog.

The content pages move to the new header, footer, width and colours in the same branch, so the
site never mixes two looks.

## Look

- **Width**: the tool uses most of a wide screen, not all of it, to give the work room.
- **Theme**: light only, no dark theme.
- **Main colour**: orange `#c2410c` (5.2:1 on white), which reads as PDF. It fills only the save
  button.
- **Second colour**: blue `#1d4ed8` (6.7:1 on white). Orange and green are the pair people with
  red–green colour blindness confuse most, and green stays for "done"; blue is orange's
  opposite, so the two never blur.
- **Destructive actions**: never filled; an icon, or an outlined button with a red label. Orange
  and red `#b91c1c` are only 1.25:1 apart, too close to tell by colour. Removing a file or
  clearing the list offers "Undo" instead of asking first.
- **Fonts and icons**: the system's own font, so nothing downloads; a small set of icons drawn as
  SVG in the code (moving, removing, opening, turning), no icon library.
- **Plain**: no decoration. It is a work tool, not a showcase.
- **Clear areas**: each area is obvious at a glance, and the key actions are easy to find.

## Identity

- **Address**: the site stays on `pdf.jakub.page` (D26).
- **Name**: PDF Tools.
- **Logo**: a page with a folded corner and a second page behind it (merging), in the main
  colour, no letters, readable at 16 px. Nothing of anyone's marks (D7): no Adobe or Acrobat
  name, no Acrobat logo or anything shaped like its white ribbon.

## Not in the first build

The table view and comparing files: neither is offered; both may come back in some form
(`BACKLOG.md`).
