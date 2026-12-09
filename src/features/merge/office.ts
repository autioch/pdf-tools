import type { OfficeKind } from '@lib/files';

const APPS: Readonly<
  Record<OfficeKind, { readonly what: string; readonly office: string; readonly google: string }>
> = {
  word: { what: 'a Word document', office: 'Word', google: 'Google Docs' },
  excel: { what: 'an Excel spreadsheet', office: 'Excel', google: 'Google Sheets' },
  powerpoint: { what: 'a PowerPoint presentation', office: 'PowerPoint', google: 'Google Slides' },
  opendocument: {
    what: 'an OpenDocument file',
    office: 'Word, Excel or PowerPoint',
    google: 'Google Docs',
  },
  office: {
    what: 'an Office document',
    office: 'Word, Excel or PowerPoint',
    google: 'Google Docs',
  },
};

/** How to turn an Office file into a PDF the page can take, in the app the visitor has. */
export function officeAdvice(kind: OfficeKind): string {
  const { what, office, google } = APPS[kind];
  return (
    `This is ${what}. This page works with PDFs and images, so save it as a PDF first: ` +
    `in ${office}, File › Save As, then choose PDF; in LibreOffice, File › Export as PDF; ` +
    `in ${google}, File › Download › PDF. On a phone, the same apps have it under Share or ` +
    `Export. Then add the PDF here.`
  );
}
