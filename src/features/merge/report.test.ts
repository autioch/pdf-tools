import type { PdfReport } from '@lib/pdf';
import { describe, expect, it } from 'vitest';
import { describeReport } from './report';

const report = (overrides: Partial<PdfReport> = {}): PdfReport => ({
  pageCount: 3,
  bytes: 2048,
  fonts: ['Inter'],
  missingFonts: [],
  textPages: 3,
  formFields: 0,
  links: 2,
  bookmarks: false,
  tagged: false,
  language: null,
  scripts: false,
  attachments: false,
  locked: false,
  restrictions: null,
  title: 'Report',
  author: null,
  ...overrides,
});

const value = (lines: ReturnType<typeof describeReport>, label: string) =>
  lines.find((line) => line.label === label)?.value;

describe('describeReport', () => {
  it('lists what the file holds, with “None” for what it doesn’t', () => {
    const lines = describeReport(report());
    expect(value(lines, 'Pages')).toBe('3');
    expect(value(lines, 'Title')).toBe('Report');
    expect(value(lines, 'Author')).toBe('None');
    expect(value(lines, 'Text you can search')).toBe('On every page');
    expect(value(lines, 'Web links')).toBe('2');
    expect(value(lines, 'Form fields')).toBe('None');
    expect(value(lines, 'Password')).toBe('None');
    expect(value(lines, 'Scripts or attachments')).toBe('None');
    expect(value(lines, 'Fonts not in the file')).toBeUndefined();
    expect(value(lines, 'Accessibility')).toBe('Not tagged');
  });

  it('says whether the file is tagged and which language it is in', () => {
    const lines = describeReport(report({ tagged: true, language: 'pl' }));
    expect(value(lines, 'Accessibility')).toBe('Tagged, Polish');
  });

  it('points to text recognition when no page has text, and counts partial ones', () => {
    expect(value(describeReport(report({ textPages: 0 })), 'Text you can search')).toContain(
      'Make the text searchable',
    );
    expect(value(describeReport(report({ textPages: 1 })), 'Text you can search')).toBe(
      'On 1 of 3 pages',
    );
  });

  it('warns about fonts the file doesn’t carry, and names limits and passwords', () => {
    const lines = describeReport(
      report({
        missingFonts: ['Arial'],
        locked: true,
        restrictions: {
          printing: 'high',
          modifying: true,
          copying: false,
          annotating: true,
          fillingForms: true,
          contentAccessibility: true,
          documentAssembly: true,
        },
      }),
    );
    expect(value(lines, 'Fonts not in the file')).toMatch(/^Arial\. /);
    expect(value(lines, 'Password')).toBe('Needed to open it');
    expect(value(lines, 'Limits')).toBe('Doesn’t allow copying text');
  });
});
