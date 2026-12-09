import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, splitPdf } from './index';
import { ALL_ALLOWED, fromBits, readRestrictions, strictest } from './permissions';
import { makeLimitedPdf, makePdf } from './test-utils';

/** A file anyone can open, with these limits; like a bank statement or a locked brochure. */
async function limited(
  permissions: NonNullable<Parameters<PDFDocument['encrypt']>[0]['permissions']>,
) {
  const doc = await PDFDocument.create();
  doc.addPage([100, 100]);
  doc.encrypt({ userPassword: '', ownerPassword: 'owner', permissions });
  return doc.save();
}

const NOTHING = {
  printing: 'none',
  modifying: false,
  copying: false,
  annotating: false,
  fillingForms: false,
  contentAccessibility: false,
  documentAssembly: false,
} as const;

describe('reading permissions', () => {
  it('decodes the /P bits for revision 3 and later', () => {
    // What pdf-lib writes for low-resolution printing only.
    expect(fromBits(-3900, 6)).toEqual({ ...NOTHING, printing: 'low' });
    expect(fromBits(-4, 3)).toEqual(ALL_ALLOWED);
    expect(fromBits(-4 & ~(1 << 11), 4).printing).toBe('low');
  });

  it('lets the old bits cover the newer ones in revision 2', () => {
    expect(fromBits(-4 & ~(1 << 4), 2)).toEqual({
      ...ALL_ALLOWED,
      copying: false,
      contentAccessibility: false,
    });
  });

  it('finds the limits of a file that opens without a password', async () => {
    expect(await readRestrictions(await makeLimitedPdf(1))).toEqual({
      ...NOTHING,
      printing: 'low',
    });
    expect(await readRestrictions(await makeLimitedPdf(1, 'RC4-128'))).toEqual({
      ...NOTHING,
      printing: 'low',
    });
  });

  it('finds none in an unencrypted file, or one that allows everything (like some bank statements)', async () => {
    expect(await readRestrictions(await makePdf(1))).toBeNull();
    expect(
      await readRestrictions(
        await limited({
          printing: 'highResolution',
          modifying: true,
          copying: true,
          annotating: true,
          fillingForms: true,
          contentAccessibility: true,
          documentAssembly: true,
        }),
      ),
    ).toBeNull();
  });

  it('keeps only what every file allows', () => {
    expect(
      strictest(
        { ...ALL_ALLOWED, copying: false, printing: 'low' },
        { ...ALL_ALLOWED, modifying: false },
      ),
    ).toEqual({ ...ALL_ALLOWED, copying: false, modifying: false, printing: 'low' });
  });
});

describe('carrying limits into the result', () => {
  it('gives the merged file the strictest limits of its sources; it still opens without asking', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await limited({ printing: 'highResolution', copying: true }) },
      { name: 'b.pdf', bytes: await makePdf(1) },
      { name: 'c.pdf', bytes: await limited({ printing: 'lowResolution', modifying: true }) },
    ]);
    expect(await readRestrictions(bytes)).toEqual({ ...NOTHING, printing: 'low' });
    expect((await PDFDocument.load(bytes, { password: '' })).getPageCount()).toBe(3);
  });

  it('leaves the limits out when asked', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makeLimitedPdf(1) }], {
      removeRestrictions: true,
    });
    expect((await PDFDocument.load(bytes)).isEncrypted).toBe(false);
  });

  it('keeps them together with a password', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makeLimitedPdf(1) }], {
      password: 'secret',
    });
    expect(await readRestrictions(bytes)).toEqual({ ...NOTHING, printing: 'low' });
    await expect(mergePdfs([{ name: 'x.pdf', bytes }])).rejects.toMatchObject({
      code: 'encrypted',
    });
  });

  it('keeps them in every part of a split', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await makeLimitedPdf(2) },
      parts: [[0], [1]],
    });
    for (const file of files) {
      expect(await readRestrictions(file)).toEqual({ ...NOTHING, printing: 'low' });
    }
  });

  it('adds nothing for files without limits', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makePdf(1) }]);
    expect((await PDFDocument.load(bytes)).isEncrypted).toBe(false);
  });
});
