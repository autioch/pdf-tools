import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, splitPdf } from './index';

const n = (key: string): PDFName => PDFName.of(key);

/**
 * A PDF of `pageCount` pages with bookmarks: "Intro" → page 1, "Part" → page 2 with a child
 * "Detail" (a GoTo action) → page 3, and "Named" → the last page through a named destination.
 */
async function makeBookmarkedPdf(pageCount = 4): Promise<Uint8Array> {
  // Bookmarks to pages past the end point at the first page instead.
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) doc.addPage([200, 200]);
  const ctx = doc.context;
  const pages = doc.getPages().map((page) => page.ref);
  const page = (index: number): PDFRef => pages[index] ?? pages[0] ?? ctx.nextRef();

  const root = ctx.nextRef();
  const [intro, part, detail, named] = [ctx.nextRef(), ctx.nextRef(), ctx.nextRef(), ctx.nextRef()];
  const title = (text: string): PDFHexString => PDFHexString.fromText(text);
  ctx.assign(
    intro,
    ctx.obj({ Title: title('Intro'), Parent: root, Next: part, Dest: [page(0), 'Fit'] }),
  );
  ctx.assign(
    part,
    ctx.obj({
      Title: title('Part'),
      Parent: root,
      Prev: intro,
      Next: named,
      First: detail,
      Last: detail,
      Count: 1,
      Dest: [page(1), 'XYZ', 0, 200, null],
    }),
  );
  ctx.assign(
    detail,
    ctx.obj({ Title: title('Detail'), Parent: part, A: { S: 'GoTo', D: [page(2), 'Fit'] } }),
  );
  ctx.assign(
    named,
    ctx.obj({ Title: title('Named'), Parent: root, Prev: part, Dest: title('end') }),
  );
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: intro, Last: named, Count: 3 }));
  doc.catalog.set(n('Outlines'), root);
  doc.catalog.set(
    n('Names'),
    ctx.obj({ Dests: { Names: [title('end'), [page(pageCount - 1), 'Fit']] } }),
  );
  return doc.save();
}

interface Bookmark {
  title: string;
  page: number;
  children: Bookmark[];
}

/** The outline of `bytes` as titles and 1-based target page numbers. */
async function bookmarks(bytes: Uint8Array): Promise<Bookmark[]> {
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages().map((page) => page.ref.toString());
  const level = (parent: PDFDict | undefined): Bookmark[] => {
    const result: Bookmark[] = [];
    let item = parent?.lookupMaybe(n('First'), PDFDict);
    while (item) {
      const title = item.lookup(n('Title'));
      const dest = item.lookupMaybe(n('Dest'), PDFArray);
      const target = dest?.get(0);
      result.push({
        title: title instanceof PDFHexString ? title.decodeText() : '',
        page: target instanceof PDFRef ? pages.indexOf(target.toString()) + 1 : 0,
        children: level(item),
      });
      item = item.lookupMaybe(n('Next'), PDFDict);
    }
    return result;
  };
  return level(doc.catalog.lookupMaybe(n('Outlines'), PDFDict));
}

/** A one-page PDF with text fields `names`, each filled with "`label` `name`". */
async function makeFormPdf(label: string, names: readonly string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 300]);
  const form = doc.getForm();
  names.forEach((name, index) => {
    const field = form.createTextField(name);
    field.setText(`${label} ${name}`);
    field.addToPage(page, { x: 10, y: 10 + index * 40, width: 200, height: 30 });
  });
  return doc.save();
}

async function fieldValues(bytes: Uint8Array): Promise<Record<string, string>> {
  const form = (await PDFDocument.load(bytes)).getForm();
  return Object.fromEntries(
    form
      .getFields()
      .map((field) => [field.getName(), form.getTextField(field.getName()).getText() ?? '']),
  );
}

const leaf = (title: string, page: number): Bookmark => ({ title, page, children: [] });

describe('bookmarks', () => {
  it('keeps the bookmarks of a single file, including actions and named destinations', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makeBookmarkedPdf() }]);
    expect(await bookmarks(bytes)).toEqual([
      leaf('Intro', 1),
      { title: 'Part', page: 2, children: [leaf('Detail', 3)] },
      leaf('Named', 4),
    ]);
  });

  it('follows the pages to their new place and drops bookmarks to left-out pages', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await makeBookmarkedPdf(), pages: [3, 0, 2] },
    ]);
    // "Part" pointed at a left-out page; its child moves up a level in its place.
    expect(await bookmarks(bytes)).toEqual([leaf('Intro', 2), leaf('Detail', 3), leaf('Named', 1)]);
  });

  it('puts each file under a bookmark with its name when merging', async () => {
    const plain = await PDFDocument.create();
    plain.addPage();
    const { bytes } = await mergePdfs([
      { name: 'plain.pdf', bytes: await plain.save() },
      { name: 'report.pdf', bytes: await makeBookmarkedPdf(2) },
    ]);
    expect(await bookmarks(bytes)).toEqual([
      leaf('plain.pdf', 1),
      {
        title: 'report.pdf',
        page: 2,
        children: [
          leaf('Intro', 2),
          { title: 'Part', page: 3, children: [leaf('Detail', 2)] },
          leaf('Named', 3),
        ],
      },
    ]);
  });

  it('adds no outline when no file has bookmarks', async () => {
    const plain = await PDFDocument.create();
    plain.addPage();
    const source = { name: 'p.pdf', bytes: await plain.save() };
    const { bytes } = await mergePdfs([source, { ...source, bytes: await plain.save() }]);
    expect(await bookmarks(bytes)).toEqual([]);
  });

  it('keeps the bookmarks that fall in each split part', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await makeBookmarkedPdf() },
      parts: [
        [0, 1],
        [2, 3],
      ],
    });
    const [first, second] = await Promise.all(files.map(bookmarks));
    expect(first).toEqual([leaf('Intro', 1), { title: 'Part', page: 2, children: [] }]);
    expect(second).toEqual([leaf('Detail', 1), leaf('Named', 2)]);
  });
});

describe('form fields', () => {
  it('keeps fields fillable, with their values', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await makeFormPdf('A', ['name', 'city']) },
      { name: 'b.pdf', bytes: await makeFormPdf('B', ['phone']) },
    ]);
    expect(await fieldValues(bytes)).toEqual({ name: 'A name', city: 'A city', phone: 'B phone' });
  });

  it('nests fields whose names clash under a field named after the file position', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await makeFormPdf('A', ['name']) },
      { name: 'b.pdf', bytes: await makeFormPdf('B', ['name', 'age']) },
    ]);
    expect(await fieldValues(bytes)).toEqual({
      name: 'A name',
      'f2.name': 'B name',
      age: 'B age',
    });
  });

  it('leaves out fields that only sit on pages not chosen', async () => {
    const doc = await PDFDocument.load(await makeFormPdf('A', ['first']));
    const second = doc.addPage([300, 300]);
    const field = doc.getForm().createTextField('second');
    field.addToPage(second, { x: 10, y: 10, width: 100, height: 30 });
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await doc.save(), pages: [0] }]);
    expect(Object.keys(await fieldValues(bytes))).toEqual(['first']);
  });

  it('keeps the fields of each split part', async () => {
    const doc = await PDFDocument.load(await makeFormPdf('A', ['first']));
    const second = doc.addPage([300, 300]);
    doc.getForm().createTextField('second').addToPage(second, { x: 10, y: 10 });
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await doc.save() },
      parts: [[0], [1]],
    });
    const names = await Promise.all(
      files.map(async (file) => Object.keys(await fieldValues(file))),
    );
    expect(names).toEqual([['first'], ['second']]);
  });
});

describe('document language', () => {
  const withLanguage = async (language?: string) => {
    const doc = await PDFDocument.create();
    doc.addPage([100, 100]);
    if (language) doc.setLanguage(language);
    return doc.save();
  };
  const languageOf = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getLanguage();

  it('keeps the language the files agree on, ignoring files without one', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await withLanguage('pl-PL') },
      { name: 'b.pdf', bytes: await withLanguage() },
      { name: 'c.pdf', bytes: await withLanguage('PL-pl') },
    ]);
    expect(await languageOf(bytes)).toBe('pl-PL');
  });

  it('sets none when the files are in different languages', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await withLanguage('pl') },
      { name: 'b.pdf', bytes: await withLanguage('en') },
    ]);
    expect(await languageOf(bytes)).toBeUndefined();
  });

  it('keeps it in every split part', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await withLanguage('de') },
      parts: [[0]],
    });
    expect(await languageOf(files[0] ?? new Uint8Array())).toBe('de');
  });
});
