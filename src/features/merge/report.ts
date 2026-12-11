import type { PdfReport } from '@lib/pdf';
import { formatBytes, pluralize } from '@shared';
import { describeAccessibility, describeLimits } from './describe';

/** One line of the report: what it is about, and what the file has. */
export interface ReportLine {
  readonly label: string;
  readonly value: string;
}

const countOrNone = (count: number): string => (count > 0 ? String(count) : 'None');

function searchable({ textPages, pageCount }: PdfReport): string {
  if (textPages === 0) {
    return 'None. For a scanned file, turn on “Make the text searchable” to add it.';
  }
  return textPages === pageCount
    ? 'On every page'
    : `On ${textPages} of ${pluralize(pageCount, 'page')}`;
}

/** The report on a saved PDF as lines to show, in the order a reader checks them. */
export function describeReport(report: PdfReport): ReportLine[] {
  const lines: ReportLine[] = [
    { label: 'Pages', value: String(report.pageCount) },
    { label: 'Size', value: formatBytes(report.bytes) },
    { label: 'Title', value: report.title ?? 'None' },
    { label: 'Author', value: report.author ?? 'None' },
    { label: 'Text you can search', value: searchable(report) },
    {
      label: 'Fonts in the file',
      value: report.fonts.length > 0 ? report.fonts.join(', ') : 'None',
    },
  ];
  if (report.missingFonts.length > 0) {
    lines.push({
      label: 'Fonts not in the file',
      value: `${report.missingFonts.join(', ')}. Other devices may show this text in a different font.`,
    });
  }
  lines.push(
    { label: 'Form fields', value: countOrNone(report.formFields) },
    { label: 'Web links', value: countOrNone(report.links) },
    { label: 'Bookmarks', value: report.bookmarks ? 'Yes' : 'None' },
    { label: 'Accessibility', value: describeAccessibility(report) },
    { label: 'Password', value: report.locked ? 'Needed to open it' : 'None' },
    {
      label: 'Limits',
      value: report.restrictions ? `Doesn’t allow ${describeLimits(report.restrictions)}` : 'None',
    },
    {
      label: 'Scripts or attachments',
      value: report.scripts || report.attachments ? 'Yes' : 'None',
    },
  );
  return lines;
}
