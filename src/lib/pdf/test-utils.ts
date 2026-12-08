import { crc32, deflateSync } from 'node:zlib';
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

/**
 * A PDF encrypted with an empty user password and an owner password, like bank statements:
 * viewers open it without asking; the owner password only limits editing and printing.
 */
export async function makeLimitedPdf(
  pageCount = 1,
  algorithm: 'AES-256' | 'RC4-128' = 'AES-256',
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    doc.addPage([150 + i, 200]).drawText(`Page ${i + 1}`, { x: 10, y: 100, size: 12 });
  }
  doc.encrypt({
    userPassword: '',
    ownerPassword: 'owner-only',
    permissions: { printing: 'lowResolution', modifying: false, copying: false },
    algorithm,
    // Bank statements still use RC4 (V2, R3); we need to open them, not make new ones.
    allowWeakCryptography: algorithm === 'RC4-128',
  });
  return doc.save();
}

/** A solid gray RGB PNG (`shade` 0–255), built in code. */
export function makePng(width: number, height: number, shade = 0x80): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, shade)]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', header),
      chunk('IDAT', pixels),
      chunk('IEND', new Uint8Array()),
    ]),
  );
}

/** The markers pdf-lib reads from a JPEG (no image data: it never decodes one). */
export function makeJpegHeader(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0,
    17,
    8,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    3,
    1,
    0x11,
    0,
    2,
    0x11,
    0,
    3,
    0x11,
    0,
    0xff,
    0xd9,
  ]);
}
