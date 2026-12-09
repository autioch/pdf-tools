import { describe, expect, it } from 'vitest';
import { officeAdvice } from './office';

describe('officeAdvice', () => {
  it('names the file type and the apps that open it', () => {
    expect(officeAdvice('excel')).toContain('This is an Excel spreadsheet.');
    expect(officeAdvice('excel')).toContain('in Excel, File › Save As, then choose PDF');
    expect(officeAdvice('excel')).toContain('in Google Sheets, File › Download › PDF');
    expect(officeAdvice('powerpoint')).toContain('in Google Slides');
    expect(officeAdvice('office')).toContain('in Word, Excel or PowerPoint');
  });

  it('always offers LibreOffice and ends with what to do next', () => {
    for (const kind of ['word', 'excel', 'powerpoint', 'opendocument', 'office'] as const) {
      expect(officeAdvice(kind)).toContain('in LibreOffice, File › Export as PDF');
      expect(officeAdvice(kind)).toMatch(/Then add the PDF here\.$/);
    }
  });
});
