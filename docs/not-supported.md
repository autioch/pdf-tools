# What the site doesn't do

Each item was considered and left out on purpose, with the reason. Visitors see the short
form in the about page's “What it doesn’t do” section (`src/pages/about.astro`); a feature the
maintainer rejects is added here with its reason ([decisions.md](decisions.md)).

## Files it won’t open

- Word, Excel and PowerPoint files. Turning them into PDFs that look right takes a whole office suite, tens of megabytes to download. The program you made the file in can already save it as PDF, and the site tells you how when you add one.
- SVG images. An SVG can load files from other websites, so it would first have to be turned into a plain picture, and the site doesn’t do that.
- HEIC and AVIF photos in browsers that can’t show them. A decoder of its own would add about 1 MB for every visitor. Safari reads HEIC; most browsers read AVIF.
- Web pages and emails. Your browser’s Print, then Save as PDF, keeps their layout better than a copy made here could.
- A single file over 1 GB. Browsers can’t reliably hold that much in memory at once, so it isn’t read at all.
- A PDF whose password you don’t know. The site opens protected files only with their password. It doesn’t guess or crack them.

## Changes it won’t make

- Editing the text already on a page. A PDF keeps each line in a fixed spot, not as paragraphs, so changed text can’t move the rest along, and the file often lacks the letters the new words need. Change the file you made the PDF from and save it as PDF again.
- Typing notes, drawing, highlighting or filling in forms. The site sorts out pages and files; it doesn’t write on them. Your browser’s own PDF viewer can usually fill in forms, and Firefox and Edge can add text and drawings.
- Splitting where a word appears, such as at every “Invoice”. It depends on the text being readable and in the same place on every page, which fails quietly on scans and unusual layouts. Split by page ranges, which you can check.
- Redacting (blacking out) text or pictures. Done wrong, the hidden text stays in the file under the black box, and a mistake leaks exactly what you meant to hide. Doing it right needs a much larger PDF engine.
- Saving a PDF as a Word, Excel or PowerPoint file. A PDF doesn’t record paragraphs, tables or slides, only where each line sits, so they have to be guessed. Guessing well takes a large paid engine, usually on a server; cheaper guesses need fixing by hand. The program you made the PDF in still has the original. To get the words out, save the pages as a text file.
- Splitting by file size or by bookmarks. Splitting by page ranges, or every few pages, covers the same ground, and you choose exactly which pages go where.
- “Fast web view” (linearizing). It only helps a PDF that sits on a web server, where a browser can show page 1 before the rest arrives. It does nothing for a file you save, send or print, and it would add a 443 KB engine to the page.
- Dragging page thumbnails into order. You can type the order instead, repeats included, which a row of thumbnails can’t show. Whole files can be dragged into order.
- Saving images as JPEG 2000 or JBIG2. Browsers have no JPEG 2000 encoder and older viewers show it badly; lossy JBIG2 is known to swap similar-looking digits.
- Promising PDF/A or PDF/UA. Merging and editing can’t guarantee that the result still meets those standards, so the site doesn’t claim it.

## Signatures

You can put a picture of your signature or a stamp on a page: “Add a signature or stamp” on a file. It doesn’t do these:

- Signing services such as Adobe Acrobat Sign. They send your file to their servers and email it to the people who sign. That can’t work without uploading it.
- Digital signatures with a certificate (the kind a PDF reader shows as “signed by”). The page would need your private key in its memory, and qualified signatures need a smart card or a signing service that a web page can’t reach.
- Drawing a signature with a mouse or finger. It rarely looks like the one you write. Sign a sheet of paper, take a photo and add that picture.
- Dragging the picture to any spot. It goes bottom right, bottom left, bottom center or top right, at the size you set, which is where signatures and stamps usually go.

## Extras it leaves out

- AI features. AI in the cloud would mean sending your file away. AI built into the browser runs only in some desktop browsers, after a large download.
- Tools for AI agents. The browser feature for this is still an experiment in one browser. An agent that can use a browser can already use this page the way a person does.
- A Polish version. Every page and message would have to be kept right in two languages, so the site is in English only.
- A downloadable release. The code is open source, so you can build and host your own copy from it.
- Accounts, cloud storage, ads, tracking and a paid version. Your files stay on your device, and there’s nothing to sign up for.
