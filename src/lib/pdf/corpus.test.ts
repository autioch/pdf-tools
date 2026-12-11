import { describe, expect, it } from 'vitest';
import { mergePdfs, reportPdf, splitPdf, type Rotation } from './index';
import { makePng } from './test-utils';
import { CORPUS, readCorpus, type CorpusFile } from './testing/corpus';
import { nodeEncoder } from './testing/encoder';
import { pixelDifference, placedText, readFacts, renderPage, type PdfFacts } from './testing/pdfjs';
import { qpdfCheck, qpdfEncrypt, qpdfProblems } from './testing/qpdf';

// Real files from other programs, checked with code that isn't ours (qpdf, pdf.js): the output
// must be valid, look the same and keep what the reader sees, and gain nothing we didn't ask for.

interface Expect {
  /** Source page index for each output page. */
  readonly pages: readonly number[];
  readonly turn?: Rotation;
  /** Most pixels allowed to differ between the source page and the output page. */
  readonly tolerance?: number;
  /** The output holds the whole file, so the outline and fields must all be there. */
  readonly whole?: boolean;
  /** The output is encrypted with this password. */
  readonly password?: string;
}

async function expectFaithful(
  entry: CorpusFile,
  source: PdfFacts,
  output: Uint8Array,
  { pages, turn = 0, tolerance = 0.005, whole = false, password }: Expect,
) {
  expect(await qpdfProblems(output, entry.inherited, password), 'qpdf --check').toEqual([]);

  const facts = await readFacts(output, password);
  expect(facts.warnings.filter((warning) => !source.warnings.includes(warning))).toEqual([]);
  expect(facts.pages).toHaveLength(pages.length);
  for (const [at, from] of pages.entries()) {
    const want = source.pages[from];
    const got = facts.pages[at];
    expect(got?.width).toBeCloseTo(want?.width ?? 0, 2);
    expect(got?.height).toBeCloseTo(want?.height ?? 0, 2);
    expect(got?.rotate).toBe(((want?.rotate ?? 0) + turn) % 360);
    expect(got?.text).toBe(want?.text);
    for (const subtype of new Set(got?.annotations)) {
      const count = (list: readonly string[] | undefined) =>
        (list ?? []).filter((item) => item === subtype).length;
      expect(count(got?.annotations), `${subtype} annotations`).toBeLessThanOrEqual(
        count(want?.annotations),
      );
    }
  }
  const kept = source.fields.filter((name) => !entry.dropsFields?.includes(name));
  if (whole) {
    expect(facts.outline).toEqual(source.outline);
    expect(facts.fields).toEqual(kept);
  } else {
    expect(source.outline).toEqual(expect.arrayContaining([...facts.outline]));
    expect(kept).toEqual(expect.arrayContaining([...facts.fields]));
  }
  expect(facts.attachments, 'attachments').toBe(0);
  expect(facts.scripts, 'scripts').toBe(0);
  // Our packet replaces the source's, and matches the document info.
  expect(facts.xmp, 'XMP metadata').toEqual(facts.info);

  const original = readCorpus(entry.file);
  for (const [at, from] of pages.entries()) {
    const annotations = !entry.redrawsFields;
    const want = await renderPage(original, from, {
      extraRotation: turn,
      password: entry.password,
      annotations,
    });
    const got = await renderPage(output, at, { annotations, password });
    expect(pixelDifference(want, got), `page ${at + 1} looks different`).toBeLessThanOrEqual(
      tolerance,
    );
  }
}

const all = (facts: PdfFacts) => facts.pages.map((_, index) => index);

describe.each(CORPUS)('$file', (entry) => {
  const source = () => ({
    name: entry.file,
    bytes: readCorpus(entry.file),
    password: entry.password,
  });

  it('merges into a valid file that looks and reads the same', async () => {
    const facts = await readFacts(readCorpus(entry.file), entry.password);
    const title = 'Q&A <draft> “2026”';
    const author = 'Zoë Ólafsdóttir';
    const { bytes } = await mergePdfs([source()], { title, author });
    await expectFaithful(entry, facts, bytes, { pages: all(facts), whole: true });
    const merged = await readFacts(bytes);
    expect(merged.xmp).toEqual({ title, author });
    // A file saved whole keeps its tags.
    expect(merged.pages.map((page) => page.roles)).toEqual(facts.pages.map((page) => page.roles));
  });

  it('reports on the merged file what pdf.js finds in it', async () => {
    const { bytes } = await mergePdfs([source()], { title: 'Report' });
    const facts = await readFacts(bytes);
    const report = await reportPdf({ name: 'out.pdf', bytes });
    expect(report.pageCount).toBe(facts.pages.length);
    // Every page pdf.js reads text on needs a font; a font alone may only draw a page number.
    const withText = facts.pages.filter((page) => page.text.trim() !== '').length;
    expect(report.textPages).toBeGreaterThanOrEqual(withText);
    expect(report.formFields > 0).toBe(facts.fields.length > 0);
    expect(report.bookmarks).toBe(facts.outline.length > 0);
    expect(report.tagged).toBe(facts.pages.some((page) => page.roles.length > 0));
    // The output keeps the source's language.
    const original = await readFacts(readCorpus(entry.file), entry.password);
    expect(report.language ?? undefined).toBe(original.language ?? undefined);
    expect(facts.language).toBe(original.language);
    expect(report).toMatchObject({ scripts: false, attachments: false, locked: false });
    expect(report.title).toBe('Report');
  });

  it('splits into one valid file per page', async () => {
    const facts = await readFacts(readCorpus(entry.file), entry.password);
    const { files } = await splitPdf({
      source: source(),
      parts: all(facts).map((index) => [index]),
    });
    for (const [index, file] of files.entries()) {
      await expectFaithful(entry, facts, file, { pages: [index] });
    }
  });

  it('turns every page a quarter clockwise', async () => {
    const facts = await readFacts(readCorpus(entry.file), entry.password);
    const rotations = Object.fromEntries(all(facts).map((index) => [index, 90 as const]));
    const { bytes } = await mergePdfs([{ ...source(), rotations }]);
    await expectFaithful(entry, facts, bytes, { pages: all(facts), turn: 90, whole: true });
  });

  it('numbers every page upright, inside the page as shown', async () => {
    const { bytes } = await mergePdfs([source()], { pageNumbers: 'bottom-right' });
    expect(await qpdfProblems(bytes, entry.inherited), 'qpdf --check').toEqual([]);
    const facts = await readFacts(bytes);
    for (const index of all(facts)) {
      const { items } = await placedText(bytes, index);
      const number = items.find(
        (item) => item.text === String(index + 1) && Math.abs(item.right - 24) < 1,
      );
      expect(number, `number on page ${index + 1}`).toMatchObject({ upright: true });
      expect(number?.bottom).toBeCloseTo(24, 0);
    }
  });

  it('lays a watermark over every page, keeping its text and annotations', async () => {
    const facts = await readFacts(readCorpus(entry.file), entry.password);
    const { bytes } = await mergePdfs(
      [source()],
      { watermark: { text: 'Draft', position: 'diagonal', strength: 'light' } },
      undefined,
      { drawText: async () => makePng(40, 10, 0x40) },
    );
    expect(await qpdfProblems(bytes, entry.inherited), 'qpdf --check').toEqual([]);
    const marked = await readFacts(bytes);
    const kept = ({ text, annotations }: PdfFacts['pages'][number]) => ({ text, annotations });
    expect(marked.pages.map(kept)).toEqual(facts.pages.map(kept));
  });

  it('fits every page to A4, keeping its text, links and fields', async () => {
    const facts = await readFacts(readCorpus(entry.file), entry.password);
    const { bytes } = await mergePdfs([source()], { pageSize: 'a4' });
    expect(await qpdfProblems(bytes, entry.inherited), 'qpdf --check').toEqual([]);
    const fitted = await readFacts(bytes);
    expect(fitted.warnings.filter((warning) => !facts.warnings.includes(warning))).toEqual([]);
    for (const [index, page] of fitted.pages.entries()) {
      const before = facts.pages[index];
      const shown = (p: { width: number; height: number; rotate: number }) =>
        p.rotate % 180 === 0 ? [p.width, p.height] : [p.height, p.width];
      const [width = 0, height = 0] = shown(page);
      const [oldWidth = 0, oldHeight = 0] = before ? shown(before) : [];
      const [short, long] = [595.28, 841.89];
      const [wantWidth, wantHeight] = oldWidth > oldHeight ? [long, short] : [short, long];
      // Pages within 1 pt of A4 already are A4, and are left as they were.
      expect(Math.abs(width - wantWidth), `page ${index + 1} width`).toBeLessThanOrEqual(1);
      expect(Math.abs(height - wantHeight), `page ${index + 1} height`).toBeLessThanOrEqual(1);
      expect(page.text).toBe(before?.text);
      expect(page.annotations).toEqual(before?.annotations);
      expect(page.roles, `page ${index + 1} tags`).toEqual(before?.roles);
    }
    expect(fitted.fields).toEqual(
      facts.fields.filter((name) => !entry.dropsFields?.includes(name)),
    );
  });

  it('adds a margin to every page, keeping its size, text, links and tags', async () => {
    const facts = await readFacts(readCorpus(entry.file), entry.password);
    const margins = { mode: 'add', top: 36, right: 36, bottom: 36, left: 36 } as const;
    const { bytes } = await mergePdfs([source()], { margins });
    expect(await qpdfProblems(bytes, entry.inherited), 'qpdf --check').toEqual([]);
    const result = await readFacts(bytes);
    expect(result.warnings.filter((warning) => !facts.warnings.includes(warning))).toEqual([]);
    const kept = ({
      width,
      height,
      rotate,
      text,
      annotations,
      roles,
    }: PdfFacts['pages'][number]) => ({
      width: Math.round(width),
      height: Math.round(height),
      rotate,
      text,
      annotations,
      roles,
    });
    expect(result.pages.map(kept)).toEqual(facts.pages.map(kept));
  });

  it('flattens fields and notes into pages that look the same', async () => {
    const original = readCorpus(entry.file);
    const facts = await readFacts(original, entry.password);
    const { bytes } = await mergePdfs([source()], { flatten: true });
    expect(await qpdfProblems(bytes, entry.inherited), 'qpdf --check').toEqual([]);
    const flat = await readFacts(bytes);
    expect(flat.warnings.filter((warning) => !facts.warnings.includes(warning))).toEqual([]);
    expect(flat.fields).toEqual([]);
    for (const [index, page] of flat.pages.entries()) {
      expect(page.annotations.filter((subtype) => subtype !== 'Link')).toEqual([]);
      const want = await renderPage(original, index, { password: entry.password });
      const got = await renderPage(bytes, index);
      expect(pixelDifference(want, got), `page ${index + 1} looks different`).toBeLessThanOrEqual(
        0.02,
      );
    }
  });

  it('shrinks images without changing how pages look', async () => {
    const facts = await readFacts(readCorpus(entry.file), entry.password);
    const { bytes } = await mergePdfs(
      [source()],
      { compress: { quality: 0.75, dpi: 150, keepSharp: true } },
      undefined,
      { encodeImage: nodeEncoder },
    );
    await expectFaithful(entry, facts, bytes, { pages: all(facts), whole: true, tolerance: 0.02 });
  });
});

describe('protected with a password', () => {
  it.each(['nested_outline.pdf', 'cmykjpeg.pdf', 'form_two_pages.pdf'])(
    '%s opens with the password in qpdf and pdf.js, and nowhere without it',
    async (file) => {
      const entry = CORPUS.find((item) => item.file === file) ?? { file };
      const facts = await readFacts(readCorpus(file));
      const { bytes } = await mergePdfs([{ name: file, bytes: readCorpus(file) }], {
        password: 'zażółć 1',
      });
      await expectFaithful(entry, facts, bytes, {
        pages: all(facts),
        whole: true,
        password: 'zażółć 1',
      });
      await expect(readFacts(bytes)).rejects.toThrow(/password/i);
      expect((await qpdfCheck(bytes)).code).not.toBe(0);
    },
  );
});

describe('encrypted by another program', () => {
  it('keeps the limits of a file qpdf restricted, and drops them when asked', async () => {
    const file = 'nested_outline.pdf';
    const facts = await readFacts(readCorpus(file));
    const restricted = await qpdfEncrypt(readCorpus(file), '', 256, [
      '--print=low',
      '--extract=n',
      '--modify=none',
    ]);
    const kept = (await mergePdfs([{ name: file, bytes: restricted }])).bytes;
    // Opens without a password (empty user password), looks and reads the same.
    await expectFaithful({ file }, facts, kept, { pages: all(facts), whole: true, password: '' });
    const report = (await qpdfCheck(kept, '')).output;
    expect(report).toContain('extract for any purpose: not allowed');
    expect(report).toContain('print high resolution: not allowed');
    expect(report).toContain('print low resolution: allowed');
    expect(report).toContain('modify anything: not allowed');

    const freed = (
      await mergePdfs([{ name: file, bytes: restricted }], { removeRestrictions: true })
    ).bytes;
    expect((await qpdfCheck(freed)).output).toContain('File is not encrypted');
  });

  it.each([256, 128] as const)('opens a file qpdf encrypted with %i-bit keys', async (bits) => {
    const entry = { file: 'nested_outline.pdf' };
    const facts = await readFacts(readCorpus(entry.file));
    const locked = await qpdfEncrypt(readCorpus(entry.file), 'secret', bits);
    const { bytes } = await mergePdfs([{ name: entry.file, bytes: locked, password: 'secret' }]);
    await expectFaithful(entry, facts, bytes, { pages: all(facts), whole: true });
  });
});

it('merges the whole corpus into one valid file', async () => {
  const sources = CORPUS.map((entry) => ({
    name: entry.file,
    bytes: readCorpus(entry.file),
    password: entry.password,
  }));
  const { bytes } = await mergePdfs(sources);
  const counts = await Promise.all(
    CORPUS.map(
      async (entry) => (await readFacts(readCorpus(entry.file), entry.password)).pages.length,
    ),
  );
  const facts = await readFacts(bytes);
  expect(facts.pages).toHaveLength(counts.reduce((sum, count) => sum + count, 0));
  expect(await qpdfProblems(bytes, /JPEG data is corrupt/)).toEqual([]);
});

it('keeps the tags of tagged files merged together, each in a part', async () => {
  const tagged = ['structure_simple.pdf', 'annotation-button-widget.pdf'];
  const { bytes } = await mergePdfs(
    tagged.map((file) => ({ name: file, bytes: readCorpus(file) })),
  );
  expect(await qpdfProblems(bytes)).toEqual([]);
  const merged = (await readFacts(bytes)).pages.flatMap((page) => page.roles);
  const sources = await Promise.all(tagged.map(async (file) => readFacts(readCorpus(file))));
  // Each file's elements, now under a part of the one document.
  const expected = sources.flatMap((facts) => [
    'Document',
    'Document > Part',
    ...facts.pages
      .flatMap((page) => page.roles)
      .filter((role) => role !== 'Document')
      .map((role) => role.replace(/^Document > /, 'Document > Part > ')),
  ]);
  expect(merged).toEqual(expected);
});
