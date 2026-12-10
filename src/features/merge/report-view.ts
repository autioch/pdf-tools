import type { PdfReport } from '@lib/pdf';
import { describeReport } from './report';

/**
 * Fill the report list after a save. Loaded on first use, so the code stays out of the page's
 * first download.
 */
export function showReport(list: HTMLElement, report: PdfReport): void {
  list.replaceChildren(
    ...describeReport(report).flatMap(({ label, value }) => {
      const term = document.createElement('dt');
      term.className = 'text-neutral-600';
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      return [term, detail];
    }),
  );
}
