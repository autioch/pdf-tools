# V2 design

The layout, look and identity of the second version of the tool page (D37, D38). The maintainer
set them; [product-spec.md](product-spec.md) still says what the product does. Answered questions
move from "Open questions" into the sections above them.

## Layout

Top to bottom:

1. **Header**: logo, name, menu.
2. **Introduction**: one short sentence, with a link to About for the details.
3. **Result settings**: only the key options, such as making the file smaller, and the choice of
   result, Merge by default. The other options sit in a part of this panel that opens; while it
   is closed, a short summary of their values shows.
4. **Adding files**: a clear area to click or drop files on. The whole window takes dropped
   files, not only this area.
5. **Added files**: above or below the adding area. Each file is one line by default: a preview
   of its first page, its name, its page count, moving it and removing it. Everything else sits
   in a part of the line that opens.
6. **Footer**: short; links, and text only where it is really needed.

## Look

- **Width**: the tool uses most of a wide screen, not all of it, to give the work room.
- **Theme**: light only, no dark theme.
- **Main colour**: from the red–orange range, so it reads as PDF. Destructive actions must not
  look like the main colour.
- **Second colour**: green or blue (open question 3).
- **Plain**: no decoration. It is a work tool, not a showcase.
- **Clear areas**: each area is obvious at a glance, and the key actions are easy to find.

## Identity

- **Address**: the site stays on `pdf.jakub.page` (D26).
- **Name**: "PDF Tools" works but is too generic; proposals in open question 8.
- **Logo**: brings a PDF file icon to mind without using anyone's marks (D7): no Adobe or Acrobat
  name, no Acrobat logo or anything shaped like its white ribbon.

## Open questions

1. **Where is the save button?** The layout doesn't place it, and it is the key action.
   Proposed: in the result settings panel, and kept in view on a phone (fixed to the bottom of
   the screen) once a file is added.
2. **Panels side by side on a wide screen?** Using the width suggests it. Proposed: on a wide
   screen the result settings sit to the right of the files, and stay in view while the list
   scrolls; on a narrow screen they stack in the order above.
3. **Second colour: blue.** Orange and green are the pair people with red–green colour blindness
   confuse most, and green is better kept for "done". Blue is orange's opposite on the colour
   wheel, so the two never blur. Measured on white: orange `#c2410c` 5.2:1, blue `#1d4ed8` 6.7:1,
   both above the 4.5:1 that text needs.
4. **How destructive actions differ.** Orange `#c2410c` and red `#b91c1c` are only 1.25:1 apart,
   too close to tell by colour alone. Proposed: the main colour fills only the save button;
   destructive actions are never filled (an icon, or an outlined button with a red label), and
   removing a file or clearing the list offers "Undo" instead of asking first.
5. **Files above or below the adding area?** Proposed: with no files, the adding area is large;
   once files are added, the list comes first and the adding area shrinks to a line below it
   ("Add more files").
6. **What stays visible in a file's line beyond the five things listed.** A file that is still
   being read, needs a password or can't be used must show it in the line itself, with the
   password field there; hiding it would stop the visitor without saying why. Proposed: the
   status and the password field stay in the line, the rest (pages, turning, text recognition,
   signature, how an image fits the page, how a file is split) opens.
7. **Which result options are key.** Proposed: the kind of result, the file name, making it
   smaller, and the save button. Opening: page size, page numbers, watermark, margins,
   flattening, password and restrictions, title and author. The options depend on the kind of
   result (comparing has no "smaller"), so the panel changes with it.
8. **Name.** Proposals, each still to be checked against registered trademarks (EUIPO TMview,
   WIPO) before choosing:
   - **Local PDF**: says the one thing that sets it apart, that the work stays on the device.
     Plain and descriptive, so weak as a trademark but hard to clash with.
   - **Sheaf**: a bundle of sheets, which is what merging makes. Short, unusual, easy to
     remember; reads well as "Sheaf PDF".
   - **Staple**: what you do to pages you keep together; friendly, easy to draw as a logo.
     Common word, so a clash is more likely.
   - **Quire**: bookbinding's word for a set of sheets; distinctive, but a task app uses it.
   - **Paper Desk**: a place to work on paper, which matches "a work tool".
   - **PDF Tools** (now): no clash, but it says nothing about why to choose it.
9. **Logo.** Proposed: a page with a folded corner and a second page behind it (merging), in the
   main colour, no letters inside, readable at 16 px. A letter inside waits for the name.
10. **Menu.** Proposed: Help (tips and questions), How it works, Privacy, About. The footer
    holds the rest: Terms, What's new, PDF facts, licences, the source code and the build.
11. **The table view.** The tool can show files as cards or as a table. With one line per
    file, the list already is a table. Proposed: one view only.
12. **Content pages.** Proposed: they move to the new header, footer, width and colours in the
    same branch, so the site never mixes two looks.
13. **Fonts and icons.** Proposed: the system's own font (no download, nothing to budget), and a
    small set of icons drawn as SVG in the code (moving, removing, opening, turning), no icon
    library.
14. **The comparison result.** Comparing shows a table of differences between files, which
    fits neither panel. Proposed: it takes the place of the file list's extra details, under the
    files, while "Compare" is chosen.
