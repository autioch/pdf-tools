# Real-file test corpus

Small PDFs made by other programs, for the checks in `src/lib/pdf/corpus.test.ts`. Every
operation (merge, split, rotate, shrink) runs on each file, and the output is checked with code
that isn't ours: `qpdf --check` (`@neslinesli93/qpdf-wasm`) for structure and pdf.js for what a
reader sees (page sizes, rotation, text, outline, form fields, annotations, and the rendered
pages compared pixel by pixel with the source).

These are the only binary fixtures in the repository; everything else is generated in code
(`src/lib/pdf/test-utils.ts`). Nothing here is personal. Keep the folder to a few MB.

## Sources and licence

All files come from the pdf.js repository's test folder,
`https://github.com/mozilla/pdf.js/tree/master/test/pdfs/` (a file's URL is that folder plus its
name), where they're distributed under the Apache License 2.0 (copy in `LICENSE-pdfjs.txt`).
Unchanged.

| File                           | Producer (as the file says)  | What it exercises                                             |
| ------------------------------ | ---------------------------- | ------------------------------------------------------------- |
| `xref_command_missing.pdf`     | not stated                   | broken cross-reference table (reader has to rebuild it)       |
| `helloworld-bad.pdf`           | not stated                   | damaged file pdf.js warns about                               |
| `scan-bad.pdf`                 | Canon (creator)              | no `startxref`, and a corrupt JPEG we copy unchanged          |
| `rotation.pdf`                 | Acrobat Distiller 8.1        | linearized file, rotated pages                                |
| `cmykjpeg.pdf`                 | Adobe PDF Library 9.90       | CMYK JPEG (shrinking leaves it alone)                         |
| `large_jpeg_downscale.pdf`     | not stated                   | 40000 × 512 px JPEG on a small page (shrinking must keep dpi) |
| `jbig2_symbol_offset.pdf`      | not stated                   | JBIG2 scan                                                    |
| `perf_codecs_jbig2.pdf`        | not stated                   | larger JBIG2 image                                            |
| `nested_outline.pdf`           | not stated                   | 9 pages, nested outline (bookmarks)                           |
| `form_two_pages.pdf`           | Adobe Acrobat 25             | AcroForm fields on two pages                                  |
| `annotation-button-widget.pdf` | Adobe LiveCycle Designer 9.0 | XFA form with buttons and JavaScript                          |
| `attachment.pdf`               | LibreOffice 6.3              | embedded file (removed in our output)                         |
| `encrypted-attachment.pdf`     | pypdf                        | encrypted file (password `000000`, from pdf.js's own tests)   |
| `signed_verified.pdf`          | not stated                   | digital signature (the field is dropped: it can't stay valid) |
| `file_url_link.pdf`            | not stated                   | `file://` link                                                |
| `bad-PageLabels.pdf`           | not stated                   | broken page labels                                            |
| `structure_simple.pdf`         | Skia/PDF m89 (Chrome)        | tagged: headings and paragraphs in a tag tree                 |

The tests also encrypt `nested_outline.pdf` with qpdf (AES-256 and RC4-128) to open files
encrypted by another program.

## Adding a file

Pick something small with a clear licence, add it to the table and to `CORPUS` in
`src/lib/pdf/testing/corpus.ts` (with the password, or any problem our output inherits from the
source), then run `npx vitest run src/lib/pdf/corpus.test.ts`.
