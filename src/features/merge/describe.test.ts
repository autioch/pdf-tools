import type { PdfInfo } from '@lib/pdf';
import { describe, expect, it } from 'vitest';
import {
  describeAccessibility,
  pageSizeHint,
  describeRemoved,
  passwordHint,
  describeLimits,
  describeSigned,
  describeBlank,
} from './describe';
import {
  createDateFormatter,
  describeFile,
  describeFonts,
  describePageSizes,
} from './file-details';

const info = (overrides: Partial<PdfInfo> = {}): PdfInfo => ({
  pageCount: 3,
  version: '1.7',
  pageSizes: [{ name: 'A4', orientation: 'portrait', widthMm: 210, heightMm: 297, count: 3 }],
  metadata: {
    title: 'Report',
    author: null,
    subject: null,
    creator: null,
    producer: 'Skia/PDF',
    created: '2024-03-01T10:00:00.000Z',
    modified: null,
  },
  size: {
    total: 1000,
    images: 600,
    fonts: 200,
    content: 100,
    attachments: 0,
    metadata: 0,
    other: 100,
  },
  imageCount: 2,
  firstPage: { width: 595, height: 842 },
  limitsOnly: false,
  restrictions: null,
  features: {
    formFields: 0,
    links: 0,
    bookmarks: false,
    javascript: false,
    attachments: false,
    riskyActions: false,
    signed: false,
    tagged: false,
    language: null,
  },
  excerpt: 'Hello world',
  fonts: [],
  ...overrides,
});
const file = { size: 2048, lastModified: 0 };
const iso = (date: Date) => date.toISOString().slice(0, 10);

describe('describeFile', () => {
  it('builds a summary and a full set of facts', () => {
    const details = describeFile(info(), file, iso);
    expect(details.summary).toBe('3 pages · A4 · 2 KB');
    expect(details.facts).toEqual({
      pages: '3',
      pageSize: 'A4',
      fileSize: '2 KB',
      fileSaved: null,
      title: 'Report',
      author: null,
      madeWith: 'Skia/PDF',
      version: 'PDF 1.7',
      created: '2024-03-01',
      modified: null,
      interactive: 'None',
      accessibility: 'Not tagged',
    });
  });

  it('says what can be clicked or filled in', () => {
    const features = (extra: Partial<PdfInfo['features']>) =>
      describeFile(info({ features: { ...info().features, ...extra } }), file, iso).facts
        .interactive;
    expect(features({})).toBe('None');
    expect(features({ formFields: 12, links: 1, bookmarks: true })).toBe(
      '12 form fields, 1 link, bookmarks',
    );
    expect(features({ links: 3 })).toBe('3 links');
  });

  it('splits size into shares that add up to 1', () => {
    const parts = describeFile(info(), file, iso).sizeParts;
    expect(parts.map((p) => p.key)).toEqual([
      'images',
      'fonts',
      'content',
      'attachments',
      'metadata',
      'other',
    ]);
    expect(parts.reduce((sum, p) => sum + p.share, 0)).toBeCloseTo(1);
  });

  it('warns about features removed in a merge, not about ones kept', () => {
    const details = describeFile(
      info({
        features: {
          formFields: 1,
          links: 0,
          bookmarks: true,
          javascript: true,
          attachments: true,
          riskyActions: true,
          signed: false,
          tagged: true,
          language: 'en-US',
        },
      }),
      file,
      iso,
    );
    expect(details.notices.map((n) => n.text)).toEqual([
      expect.stringContaining('scripts'),
      expect.stringContaining('open programs'),
      expect.stringContaining('attached files'),
      expect.stringContaining('screen readers'),
    ]);
  });

  it('says whether a file is tagged for screen readers, and its language', () => {
    const features = info().features;
    expect(describeAccessibility(features)).toBe('Not tagged');
    expect(describeAccessibility({ ...features, tagged: true })).toBe('Tagged');
    expect(describeAccessibility({ ...features, tagged: true, language: 'en-US' })).toBe(
      'Tagged, American English',
    );
    expect(describeAccessibility({ ...features, language: 'x-made-up!' })).toBe(
      'Not tagged, x-made-up!',
    );
  });

  it('names what a file’s owner forbids, and says the merged file keeps it', () => {
    const restrictions = {
      printing: 'low',
      modifying: false,
      copying: false,
      annotating: true,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: true,
    } as const;
    expect(describeFile(info({ limitsOnly: true, restrictions }), file, iso).notices).toEqual([
      {
        tone: 'info',
        text: 'Opens without a password, but its owner doesn’t allow high-quality printing, copying text or editing. The merged file keeps these limits unless you remove them in More settings.',
        important: true,
      },
    ]);
  });

  it('says when an owner password limits nothing', () => {
    expect(describeFile(info({ limitsOnly: true }), file, iso).notices).toEqual([
      expect.objectContaining({
        tone: 'info',
        text: expect.stringContaining('doesn’t limit anything'),
      }),
    ]);
  });

  it('says when a file was opened with a password', () => {
    expect(describeFile(info(), file, iso, true).notices[0]?.text).toBe(
      'Opened with your password. The merged file won’t have one.',
    );
  });

  it('lists what the merge left out', () => {
    const none = { scripts: 0, launches: 0, submits: 0, attachments: 0, other: 0 };
    expect(describeRemoved(none)).toBeNull();
    expect(describeRemoved({ ...none, scripts: 1 })).toBe('Left out for safety: 1 script.');
    expect(describeRemoved({ ...none, scripts: 3, attachments: 1, launches: 1, submits: 1 })).toBe(
      'Left out for safety: 3 scripts, 1 attached file and 2 risky links or buttons.',
    );
  });

  it('spots scans: image-heavy, no text', () => {
    const scan = info({
      excerpt: null,
      imageCount: 3,
      size: {
        total: 1000,
        images: 900,
        fonts: 0,
        content: 20,
        attachments: 0,
        metadata: 0,
        other: 80,
      },
    });
    expect(describeFile(scan, file, iso).notices).toEqual([
      { tone: 'info', text: expect.stringContaining('Looks like a scan'), important: false },
    ]);
    expect(describeFile(info({ excerpt: null }), file, iso).notices).toEqual([]);
    expect(describeFile({ ...scan, excerpt: 'Hello' }, file, iso).notices).toEqual([]);
  });
});

describe('describePageSizes', () => {
  it('names mixed and non-standard sizes', () => {
    expect(
      describePageSizes([
        { name: 'A4', orientation: 'portrait', widthMm: 210, heightMm: 297, count: 2 },
        { name: 'Letter', orientation: 'landscape', widthMm: 279, heightMm: 216, count: 1 },
      ]),
    ).toBe('Mixed: 2× A4, 1× Letter landscape');
    expect(
      describePageSizes([
        { name: null, orientation: 'portrait', widthMm: 100, heightMm: 200, count: 1 },
      ]),
    ).toBe('100 × 200 mm');
    expect(describePageSizes([])).toBeNull();
  });
});

describe('createDateFormatter', () => {
  it('formats in the given locale', () => {
    expect(createDateFormatter('en-GB')(new Date(2024, 2, 1, 10, 0))).toBe('1 Mar 2024, 10:00');
  });
});

describe('describeFonts', () => {
  it('lists embedded fonts with their sizes, marking subsets', () => {
    expect(
      describeFonts([
        { name: 'Inter-Regular', subset: true, bytes: 120 * 1024 },
        { name: 'Arial', subset: false, bytes: 40 * 1024 },
      ]),
    ).toBe('Inter-Regular (subset) 120 KB, Arial 40 KB');
  });

  it('shortens long lists and says nothing when no font is embedded', () => {
    const fonts = Array.from({ length: 7 }, (_, i) => ({
      name: `F${i}`,
      subset: false,
      bytes: 1024,
    }));
    expect(describeFonts(fonts)).toBe('F0 1 KB, F1 1 KB, F2 1 KB, F3 1 KB, F4 1 KB and 2 more');
    expect(describeFonts([])).toBeNull();
  });

  it('is part of the file details', () => {
    const details = describeFile(
      info({ fonts: [{ name: 'Inter', subset: false, bytes: 2048 }] }),
      file,
      createDateFormatter('en-GB'),
      false,
    );
    expect(details.fonts).toBe('Inter 2 KB');
  });
});

describe('passwordHint', () => {
  it('asks for a password until one is typed', () => {
    expect(passwordHint('', false)).toBe('Type a password, or the file will be saved without one.');
    expect(passwordHint('', true)).toBe('Type a password, or the files will be saved without one.');
  });

  it('warns that a lost password is lost for good', () => {
    expect(passwordHint('x', false)).toBe(
      'Anyone opening the file will need it. Keep it somewhere safe: a lost password can’t be recovered.',
    );
    expect(passwordHint('x', true)).toMatch(/^Every PDF in the ZIP gets this password\./);
  });
});

describe('describeLimits', () => {
  const all = {
    printing: 'high',
    modifying: true,
    copying: true,
    annotating: true,
    fillingForms: true,
    contentAccessibility: true,
    documentAssembly: true,
  } as const;

  it('lists each limit once, in plain words', () => {
    expect(describeLimits({ ...all, printing: 'none' })).toBe('printing');
    expect(describeLimits({ ...all, copying: false, modifying: false })).toBe(
      'copying text or editing',
    );
    expect(describeLimits({ ...all, contentAccessibility: false })).toBe('some uses of its text');
  });
});

describe('describeBlank', () => {
  it('lists the pages that look blank, joining runs', () => {
    expect(describeBlank([])).toBeNull();
    expect(describeBlank([3])).toBe('Page 3 looks blank.');
    expect(describeBlank([3, 7])).toBe('Pages 3 and 7 look blank.');
    expect(describeBlank([2, 3, 4, 9, 12])).toBe('Pages 2–4, 9 and 12 look blank.');
  });
});

describe('describeSigned', () => {
  it('names signed files, or says nothing', () => {
    expect(describeSigned([])).toBeNull();
    expect(describeSigned(['deal.pdf'])).toMatch(/^“deal\.pdf” was digitally signed\. /);
    expect(describeSigned(['a.pdf', 'b.pdf', 'c.pdf'])).toMatch(
      /^“a\.pdf”, “b\.pdf” and “c\.pdf” were digitally signed\. /,
    );
  });
});

describe('pageSizeHint', () => {
  const a4 = {
    name: 'A4',
    orientation: 'portrait',
    widthMm: 210,
    heightMm: 297,
    count: 2,
  } as const;
  const odd = {
    name: null,
    orientation: 'portrait',
    widthMm: 299,
    heightMm: 412,
    count: 1,
  } as const;
  const letter = { ...a4, name: 'Letter', widthMm: 216, heightMm: 279 } as const;

  it('stays quiet when every page is one standard size', () => {
    expect(pageSizeHint([[a4], [a4]])).toBeNull();
    expect(pageSizeHint([])).toBeNull();
  });

  it('names a single non-standard size', () => {
    expect(pageSizeHint([[odd], [odd]])).toBe(
      'Pages keep their size, 299 × 412 mm. Choose A4 or Letter to change it.',
    );
  });

  it('lists several sizes across files, at most three', () => {
    expect(pageSizeHint([[odd], [a4]])).toBe(
      'Pages keep their own sizes: 299 × 412 mm, A4. Choose A4 or Letter to make them match.',
    );
    const tiny = { ...odd, widthMm: 100, heightMm: 100, orientation: 'square' } as const;
    expect(
      pageSizeHint([
        [odd, a4],
        [letter, tiny],
      ]),
    ).toBe(
      'Pages keep their own sizes: 299 × 412 mm, A4, Letter and 1 more. Choose A4 or Letter to make them match.',
    );
  });
});
