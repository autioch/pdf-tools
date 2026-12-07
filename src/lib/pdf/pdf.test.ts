import { describe, expect, it } from 'vitest';
import { inspectPdf, mergePdfs, PdfError } from './index';
import { makePdf, pageWidths } from './test-utils';

describe('mergePdfs', () => {
  it('concatenates pages in source order', async () => {
    const a = await makePdf(2); // widths 100, 101
    const b = await makePdf(3); // widths 100, 101, 102
    const merged = await mergePdfs([
      { name: 'b.pdf', bytes: b },
      { name: 'a.pdf', bytes: a },
    ]);
    expect(await pageWidths(merged)).toEqual([100, 101, 102, 100, 101]);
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

describe('inspectPdf', () => {
  it('returns the page count', async () => {
    expect(await inspectPdf({ name: 'x.pdf', bytes: await makePdf(4) })).toMatchObject({
      pageCount: 4,
    });
  });
});
