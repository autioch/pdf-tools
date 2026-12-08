import { PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';

/** Build a PDF with `pageCount` pages; page N has width 100 + N so order is verifiable. */
export async function makePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) doc.addPage([100 + i, 200]);
  return doc.save();
}

export async function pageWidths(bytes: Uint8Array): Promise<number[]> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => page.getWidth());
}

/**
 * One page carrying every kind of active content we strip, plus one web link that must stay.
 * Built in code so no binary fixture is committed.
 */
export async function makeHostilePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 200]);
  const ctx = doc.context;
  const script = (code: string) => ctx.obj({ S: 'JavaScript', JS: PDFString.of(code) });
  page.node.set(PDFName.of('AA'), ctx.obj({ O: script('app.alert("open")') }));
  const field = ctx.register(
    ctx.obj({ FT: 'Tx', T: PDFString.of('total'), AA: ctx.obj({ C: script('calc()') }) }),
  );
  const annots = [
    { Subtype: 'Link', A: { S: 'Launch', F: PDFString.of('calc.exe') } },
    { Subtype: 'Link', A: { S: 'URI', URI: PDFString.of('https://example.com/') } },
    { Subtype: 'Link', A: { S: 'GoTo', D: [0, 'Fit'] } },
    { Subtype: 'Link', A: { S: 'GoTo', D: [0, 'Fit'], Next: script('next()') } },
    { Subtype: 'Widget', FT: 'Btn', A: { S: 'SubmitForm', F: PDFString.of('https://x.test/') } },
    { Subtype: 'Widget', Parent: field },
    { Subtype: 'FileAttachment', FS: { Type: 'Filespec', F: PDFString.of('x.exe') } },
  ].map((annot, i) =>
    ctx.register(ctx.obj({ Type: 'Annot', Rect: [i * 30, 0, i * 30 + 25, 25], ...annot })),
  );
  page.node.set(PDFName.of('Annots'), ctx.obj(annots));
  doc.catalog.set(PDFName.of('OpenAction'), script('app.alert("catalog")'));
  return doc.save({ useObjectStreams: false });
}

/** The PDF's objects as text (uncompressed objects only), for "does X appear" checks. */
export async function pdfText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  return new TextDecoder('latin1').decode(await doc.save({ useObjectStreams: false }));
}

/** A one-page PDF that needs `password` to open (AES-256). */
export async function makeEncryptedPdf(password: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([150, 200]);
  doc.encrypt({ userPassword: password, ownerPassword: `${password}-owner` });
  return doc.save();
}
