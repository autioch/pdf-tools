import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { inspectPdf, mergePdfs, PdfError, splitPdf } from './index';
import {
  makeEncryptedPdf,
  makeHostilePdf,
  makeLimitedPdf,
  makePdf,
  pageWidths,
} from './test-utils';

describe('mergePdfs', () => {
  it('concatenates pages in source order', async () => {
    const a = await makePdf(2); // widths 100, 101
    const b = await makePdf(3); // widths 100, 101, 102
    const { bytes: merged } = await mergePdfs([
      { name: 'b.pdf', bytes: b },
      { name: 'a.pdf', bytes: a },
    ]);
    expect(await pageWidths(merged)).toEqual([100, 101, 102, 100, 101]);
  });

  it('reports progress before each source and before saving', async () => {
    const steps: string[] = [];
    await mergePdfs(
      [
        { name: 'a.pdf', bytes: await makePdf(1) },
        { name: 'b.pdf', bytes: await makePdf(1) },
      ],
      {},
      ({ stage, done, total }) => steps.push(`${stage} ${done}/${total}`),
    );
    expect(steps).toEqual(['reading 0/2', 'reading 1/2', 'saving 2/2']);
  });

  it('copies only the chosen pages, in the order given', async () => {
    const a = await makePdf(4); // widths 100–103
    const b = await makePdf(2);
    const { bytes: merged } = await mergePdfs([
      { name: 'a.pdf', bytes: a, pages: [3, 0, 2] },
      { name: 'b.pdf', bytes: b },
    ]);
    expect(await pageWidths(merged)).toEqual([103, 100, 102, 100, 101]);
  });

  it('copies a page more than once when asked, as separate pages', async () => {
    const a = await makePdf(3);
    const { bytes: merged } = await mergePdfs([{ name: 'a.pdf', bytes: a, pages: [2, 0, 2] }]);
    expect(await pageWidths(merged)).toEqual([102, 100, 102]);
    const doc = await PDFDocument.load(merged);
    const refs = doc.getPages().map((page) => page.ref.toString());
    expect(new Set(refs).size).toBe(3);
  });

  it('turns pages by the requested rotation, on top of their own', async () => {
    const source = await PDFDocument.load(await makePdf(3));
    source.getPage(2).setRotation(degrees(90));
    const { bytes: merged } = await mergePdfs([
      { name: 'a.pdf', bytes: await source.save(), pages: [0, 2, 0], rotations: { 0: 90, 2: 270 } },
    ]);
    const doc = await PDFDocument.load(merged);
    expect(doc.getPages().map((page) => page.getRotation().angle)).toEqual([90, 0, 90]);
  });

  it('adds blank pages sized like the page before them, or the first page when they lead', async () => {
    const source = await PDFDocument.load(await makePdf(3)); // widths 100–102, height 200
    source.getPage(2).setRotation(degrees(90));
    const { bytes: merged } = await mergePdfs([
      { name: 'a.pdf', bytes: await source.save(), pages: [-1, 1, -1, 2, -1, -1] },
    ]);
    const doc = await PDFDocument.load(merged);
    const sizes = doc.getPages().map((page) => [page.getWidth(), page.getHeight()]);
    // The rotated page shows 200 × 102, and so do the blank pages after it.
    expect(sizes).toEqual([
      [100, 200],
      [101, 200],
      [101, 200],
      [102, 200],
      [200, 102],
      [200, 102],
    ]);
    expect(doc.getPages().map((page) => page.getRotation().angle)).toEqual([0, 0, 0, 90, 0, 0]);
  });

  it('rejects empty or out-of-range page lists', async () => {
    const a = await makePdf(2);
    for (const pages of [[], [2], [-2], [0.5]]) {
      await expect(mergePdfs([{ name: 'a.pdf', bytes: a.slice(), pages }])).rejects.toMatchObject({
        code: 'invalid-pages',
        source: 'a.pdf',
      });
    }
  });

  it('rejects password-protected files with a clear error', async () => {
    const locked = await makeEncryptedPdf('secret');
    await expect(mergePdfs([{ name: 'locked.pdf', bytes: locked }])).rejects.toMatchObject({
      code: 'encrypted',
      source: 'locked.pdf',
    });
  });

  it('opens password-protected files with the right password, and writes them unprotected', async () => {
    const locked = await makeEncryptedPdf('secret');
    await expect(
      mergePdfs([{ name: 'locked.pdf', bytes: locked.slice(), password: 'nope' }]),
    ).rejects.toMatchObject({ code: 'wrong-password', source: 'locked.pdf' });
    const { bytes } = await mergePdfs([{ name: 'locked.pdf', bytes: locked, password: 'secret' }]);
    expect(await pageWidths(bytes)).toEqual([150]);
  });

  it('opens files whose password only limits editing, and keeps the limits', async () => {
    const { bytes } = await mergePdfs([{ name: 'statement.pdf', bytes: await makeLimitedPdf(2) }]);
    // Still opens without asking (empty user password), with the source's limits.
    const out = await PDFDocument.load(bytes, { password: '' });
    expect(out.getPages().map((page) => page.getWidth())).toEqual([150, 151]);
    await expect(PDFDocument.load(bytes)).rejects.toThrow(/encrypted/i);
  });

  it('rejects empty input', async () => {
    await expect(mergePdfs([])).rejects.toMatchObject({ code: 'empty-input' });
  });

  it('reports which source is invalid', async () => {
    const good = await makePdf(1);
    const bad = new TextEncoder().encode('not a pdf');
    const result = mergePdfs([
      { name: 'good.pdf', bytes: good },
      { name: 'bad.pdf', bytes: bad },
    ]);
    await expect(result).rejects.toBeInstanceOf(PdfError);
    await expect(result).rejects.toMatchObject({ code: 'invalid', source: 'bad.pdf' });
  });
});

describe('splitPdf', () => {
  it('splits files whose password only limits editing', async () => {
    const { files } = await splitPdf({
      source: { name: 'statement.pdf', bytes: await makeLimitedPdf(2) },
      parts: [[0], [1]],
    });
    // The parts keep the limits, so they open with the empty user password like the source.
    const widths = await Promise.all(
      files.map(async (file) =>
        (await PDFDocument.load(file, { password: '' })).getPages().map((page) => page.getWidth()),
      ),
    );
    expect(widths).toEqual([[150], [151]]);
  });

  it('saves each part as its own PDF, pages in the order given', async () => {
    const bytes = await makePdf(5); // widths 100–104
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes },
      parts: [[0, 1, 2], [4, 3], [2]],
    });
    expect(await Promise.all(files.map(pageWidths))).toEqual([[100, 101, 102], [104, 103], [102]]);
  });

  it('turns pages in every part they appear in', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await makePdf(2), rotations: { 1: 90 } },
      parts: [[0, 1], [1]],
    });
    const angles = await Promise.all(
      files.map(async (file) =>
        (await PDFDocument.load(file)).getPages().map((page) => page.getRotation().angle),
      ),
    );
    expect(angles).toEqual([[0, 90], [90]]);
  });

  it('strips active content from every part and adds up what it removed', async () => {
    const { report } = await splitPdf({
      source: { name: 'evil.pdf', bytes: await makeHostilePdf() },
      parts: [[0], [0]],
    });
    const single = (await mergePdfs([{ name: 'evil.pdf', bytes: await makeHostilePdf() }])).report;
    expect(report.launches).toBe(single.launches * 2);
    expect(report.scripts).toBeGreaterThan(0);
  });

  it('rejects empty or out-of-range parts', async () => {
    const source = { name: 'a.pdf', bytes: await makePdf(2) };
    await expect(splitPdf({ source, parts: [] })).rejects.toMatchObject({ code: 'empty-input' });
    await expect(splitPdf({ source, parts: [[0], []] })).rejects.toMatchObject({
      code: 'invalid-pages',
    });
    await expect(splitPdf({ source, parts: [[2]] })).rejects.toBeInstanceOf(PdfError);
  });
});

describe('inspectPdf', () => {
  it('returns the page count', async () => {
    expect(await inspectPdf({ name: 'x.pdf', bytes: await makePdf(4) })).toMatchObject({
      pageCount: 4,
      limitsOnly: false,
    });
  });

  it.each(['AES-256', 'RC4-128'] as const)(
    'opens a file whose password only limits editing (%s), and says so',
    async (algorithm) => {
      expect(
        await inspectPdf({ name: 'statement.pdf', bytes: await makeLimitedPdf(3, algorithm) }),
      ).toMatchObject({
        pageCount: 3,
        limitsOnly: true,
        restrictions: { printing: 'low', copying: false, modifying: false },
        excerpt: 'Page 1 Page 2 Page 3',
      });
    },
  );

  it('still asks for a password when the empty one doesn’t open the file', async () => {
    await expect(
      inspectPdf({ name: 'locked.pdf', bytes: await makeEncryptedPdf('secret') }),
    ).rejects.toMatchObject({ code: 'encrypted' });
  });
});
