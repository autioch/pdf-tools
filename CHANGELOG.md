# Changelog

What changed on pdf.jakub.page that you can see or use, newest first. Fixes behind the scenes
and test changes are left out; the full list is in the
[commit history](https://github.com/autioch/pdf-tools/commits/main/).

## 2026-12-14

- The footer names the commit each page was built from, linked to its code on GitHub.
- The header badge now reads “Runs in your browser”.
- When you compare files, the results sit next to each file’s name, so you see them without scrolling sideways, on a phone too.

## 2026-12-12

- Terms of use: a short page with the rules for using the site, linked in the footer.
- The Privacy page says who runs the site, why Netlify keeps its request logs and on what legal basis, and what you can ask for under the GDPR.

## 2026-12-11

- Text recognition reads French, German and Spanish too. “Text recognition offline” in the footer shows which languages are on your device and keeps the others for use without internet; the installed app keeps English and your browser’s language by itself.
- Save as text: “Text (.txt)” saves the words of the chosen pages, line by line, with columns kept apart. Scans give their text when “Make the text searchable” is on.
- Duplicate a file’s card with its page choice and other settings, for example to use pages 1–3 of a file, then another file, then pages 4–6 of the first.
- Compare PDFs: choose “Compare with the first file” to see, for each file, which pages have different text or look different, and save a report with the changes marked in red.
- Margins: add a white margin around every page, all sides or each side in mm, or trim the edges. Pages keep their size.
- Tags for screen readers stay when you pick or reorder pages, or merge tagged files, as long as every file has them.
- A file tagged for screen readers keeps its tags when you save it on its own with all its pages in order, even with page numbers, a watermark or a new page size.
- The result keeps the language set in your files, when they agree, so screen readers read it in the right voice.
- Each file, and the saved result, says whether it’s tagged for screen readers and which language it’s in. A file with tags says the merged file won’t keep them.
- Add a blank page: with “Keep the order I type”, type “blank” where it should go, like 1–3, blank, 4.
- “Not supported” now covers editing text, writing or drawing on pages, filling in forms, drawn signatures, splitting where a word appears, and saving as Word, Excel or PowerPoint.
- While the text reader downloads for the first time, the status says so instead of showing page 1.
- Add a signature or stamp: put a picture of it on the last page, or any page, with a preview.
- Add a watermark: your text across every page or along the bottom, in any language.
- Save pages as images: choose “Pages as images” to get JPEG or PNG files, one per page.
- Under “Page size”, a note says which page sizes the result keeps, when they aren’t all one standard size such as A4.
- A page that lists what the site doesn’t do, and why: “Not supported” in the footer.
- New pages: Privacy, About, FAQ, Tips, PDF facts, How it works, and this changelog.
- Links to every page in the header and footer, and a page for addresses that don’t exist.
- Flatten forms and notes: filled-in fields, comments and stamps are drawn onto the page.
- Blank pages are pointed out, and you can leave them out of the result.
- Diagrams and screenshots stay sharp when making a file smaller.
- Files are sent to the merge one at a time, so large merges need less memory.
- The heading says what the tool guarantees: your files stay on your device.

## 2026-12-10

- The saved file’s details list what it holds, with a warning when merging drops a signature.
- GIF, BMP and AVIF images, and TIFF images with several pages, can be added.
- Browsers too old for the tool get a message saying so.

## 2026-12-09

- Protect the result with a password, or keep a file’s print, copy and edit restrictions.
- Set the title and author of the result.
- Add page numbers, and fit every page to A4 or Letter.
- Adding a Word, Excel or PowerPoint file explains how to save it as a PDF first.
- Drop files anywhere on the page.
- A table view of the file list.
- The licenses of everything the site uses, linked from the footer.

## 2026-12-08

- Make scans searchable with text recognition (OCR).
- Make files smaller: one copy of repeated fonts and images, and large images saved again at a
  lower resolution.
- Add images to the merge: JPEG, PNG, WebP and HEIC.
- Split files into separate PDFs, saved as a ZIP.
- Pick and rotate pages from a grid of thumbnails, or type the pages you want in any order.
- Open password-protected files with their password, and bank statements that only limit
  editing without asking for one.
- Reorder files by dragging them, see merge progress and cancel a merge.
- Bookmarks and form fields are kept when merging; scripts and other active content are removed.
- Works offline once the page has loaded, and can be installed as an app.
- Each file’s details show what takes up its space and what’s interactive in it.
- Works on small touch screens.

## 2026-12-07

- First version: merge PDF files in your browser, choose pages per file, and see each file’s
  details.
