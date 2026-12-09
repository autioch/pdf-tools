import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, splitPdf } from './index';
import { makePdf } from './test-utils';

/** Whether `bytes` opens without a password, and with `password`. */
async function opens(bytes: Uint8Array, password: string) {
  const plain = await mergePdfs([{ name: 'x.pdf', bytes: bytes.slice() }]).then(
    () => 'opened',
    (error: { code?: string }) => error.code,
  );
  const unlocked = await mergePdfs([{ name: 'x.pdf', bytes: bytes.slice(), password }]);
  return { plain, pages: (await PDFDocument.load(unlocked.bytes)).getPageCount() };
}

describe('protecting the result with a password', () => {
  it('encrypts the merged file so it opens only with the password', async () => {
    const { bytes } = await mergePdfs(
      [
        { name: 'a.pdf', bytes: await makePdf(2) },
        { name: 'b.pdf', bytes: await makePdf(1) },
      ],
      { password: 'zażółć 123' },
    );
    expect(await opens(bytes, 'zażółć 123')).toEqual({ plain: 'encrypted', pages: 3 });
    await expect(mergePdfs([{ name: 'x.pdf', bytes, password: 'wrong' }])).rejects.toMatchObject({
      code: 'wrong-password',
    });
  });

  it('uses AES-256 and grants every permission', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makePdf(1) }], {
      password: 'secret',
    });
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text).toMatch(/\/V 5\b/);
    expect(text).toMatch(/\/R 6\b/);
    // P is the permission bit field; -4 (0xFFFFFFFC) means everything allowed.
    expect(text).toMatch(/\/P -4\b/);
  });

  it('encrypts every part of a split', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await makePdf(3) },
      parts: [[0], [1, 2]],
      password: 'secret',
    });
    expect(await Promise.all(files.map((file) => opens(file, 'secret')))).toEqual([
      { plain: 'encrypted', pages: 1 },
      { plain: 'encrypted', pages: 2 },
    ]);
  });

  it('leaves the file unencrypted without a password', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makePdf(1) }], {
      password: '',
    });
    expect((await PDFDocument.load(bytes)).isEncrypted).toBe(false);
  });
});
