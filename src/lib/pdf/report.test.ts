import { PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { inspectPdf, mergePdfs, reportPdf } from './index';
import { makeEncryptedPdf, makeLimitedPdf, makePdf, makePng } from './test-utils';

const fontDicts = (doc: PDFDocument) =>
  doc.context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter(
      (object): object is PDFDict =>
        object instanceof PDFDict && object.get(PDFName.of('Type')) === PDFName.of('Font'),
    );

/** Page 1: text in a font the file carries; page 2: a scan; page 3: text in a font it doesn't. */
async function mixedPdf(): Promise<Uint8Array> {
  const created = await PDFDocument.create();
  const carried = await created.embedFont(StandardFonts.Helvetica);
  const notCarried = await created.embedFont(StandardFonts.Courier);
  created.addPage([300, 200]).drawText('Carried', { x: 20, y: 100, font: carried });
  const scan = await created.embedPng(makePng(30, 20));
  created.addPage([300, 200]).drawImage(scan, { x: 0, y: 0, width: 300, height: 200 });
  created.addPage([300, 200]).drawText('Not carried', { x: 20, y: 100, font: notCarried });
  created.setTitle('Mixed');
  created.setAuthor('Ann');
  const doc = await PDFDocument.load(await created.save());
  for (const dict of fontDicts(doc)) {
    if (dict.get(PDFName.of('BaseFont')) === PDFName.of('Courier')) {
      // Like a Word export that names Arial without carrying it.
      dict.set(PDFName.of('BaseFont'), PDFName.of('Arial,Bold'));
      continue;
    }
    const file = doc.context.register(
      doc.context.stream(new Uint8Array(100).fill(7), { Subtype: 'Type1C' }),
    );
    const descriptor = doc.context.register(
      doc.context.obj({ Type: 'FontDescriptor', FontName: 'ABCDEF+Inter', FontFile3: file }),
    );
    dict.set(PDFName.of('FontDescriptor'), descriptor);
    dict.set(PDFName.of('BaseFont'), PDFName.of('ABCDEF+Inter'));
  }
  const page = doc.getPage(0);
  // The field gives the page its annotation list.
  doc.getForm().createTextField('name').addToPage(page, { x: 10, y: 10 });
  page.node.Annots()?.push(
    doc.context.register(
      doc.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [0, 0, 9, 9],
        A: { S: 'URI', URI: PDFString.of('https://example.com') },
      }),
    ),
  );
  return doc.save();
}

describe('reportPdf', () => {
  it('lists fonts carried and not, pages with text, fields, title and author', async () => {
    const bytes = await mixedPdf();
    const report = await reportPdf({ name: 'out.pdf', bytes });
    expect(report).toMatchObject({
      pageCount: 3,
      bytes: bytes.length,
      fonts: ['Inter'],
      missingFonts: ['Arial,Bold'],
      textPages: 2,
      formFields: 1,
      links: 1,
      bookmarks: false,
      scripts: false,
      attachments: false,
      locked: false,
      restrictions: null,
      title: 'Mixed',
      author: 'Ann',
    });
  });

  it('leaves out the standard fonts every viewer has', async () => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText('Hi', { font: await doc.embedFont(StandardFonts.TimesRoman) });
    const report = await reportPdf({ name: 'out.pdf', bytes: await doc.save() });
    expect(report).toMatchObject({ fonts: [], missingFonts: [], textPages: 1 });
  });

  it('tells a file that needs a password from one that only limits what readers do', async () => {
    const locked = await reportPdf({
      name: 'locked.pdf',
      bytes: await makeEncryptedPdf('secret'),
      password: 'secret',
    });
    expect(locked.locked).toBe(true);
    const limited = await reportPdf({ name: 'limited.pdf', bytes: await makeLimitedPdf() });
    expect(limited.locked).toBe(false);
    expect(limited.restrictions).toMatchObject({ copying: false, modifying: false });
  });
});

describe('reading encrypted files', () => {
  it('reads the title and author of a file that needs a password', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makePdf(1) }], {
      title: 'Hello',
      author: 'Ann',
      password: 'secret',
    });
    const report = await reportPdf({ name: 'out.pdf', bytes, password: 'secret' });
    expect(report).toMatchObject({ title: 'Hello', author: 'Ann', locked: true });
    const info = await inspectPdf({ name: 'out.pdf', bytes, password: 'secret' });
    expect(info.metadata).toMatchObject({ title: 'Hello', author: 'Ann' });
  });
});

describe('signatures', () => {
  it('notices a signed file', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const signature = doc.context.register(
      doc.context.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached' }),
    );
    const field = doc.context.register(
      doc.context.obj({ FT: 'Sig', T: PDFString.of('Signature1'), V: signature }),
    );
    doc.catalog.set(PDFName.of('AcroForm'), doc.context.obj({ Fields: [field], SigFlags: 3 }));
    const signed = await inspectPdf({ name: 's.pdf', bytes: await doc.save() });
    expect(signed.features.signed).toBe(true);

    const blank = await PDFDocument.create();
    blank.addPage();
    const unsigned = await inspectPdf({ name: 'u.pdf', bytes: await blank.save() });
    expect(unsigned.features.signed).toBe(false);
  });
});
