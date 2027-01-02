import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { expect, openDetails, test } from './fixtures';

/** Four pages with a line of text each, except page 3, which has only a page number. */
async function withBlankPage(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let number = 1; number <= 4; number++) {
    const page = doc.addPage([595, 842]);
    if (number !== 3) page.drawText(`Chapter ${number}`, { x: 72, y: 700, size: 14, font });
    page.drawText(String(number), { x: 290, y: 24, size: 10, font });
  }
  return Buffer.from(await doc.save());
}

test('spots a blank page and leaves it out on request', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-ref="input"]').setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: await withBlankPage(),
  });
  await expect(page.getByRole('button', { name: 'Details: report.pdf, 1 note' })).toBeVisible();
  await openDetails(page, 'report.pdf');
  await expect(page.getByText('Page 3 looks blank.')).toBeVisible();

  await page.getByRole('button', { name: 'Leave them out: report.pdf' }).click();
  await expect(page.getByRole('combobox', { name: 'Pages to use: report.pdf' })).toHaveValue(
    'except',
  );
  const ranges = page.getByRole('textbox', { name: 'Page numbers: report.pdf' });
  await expect(ranges).toHaveValue('3');
  await expect(ranges).toBeFocused();
  await expect(page.getByText('Page 3 looks blank.')).toBeHidden();
  await expect(page.getByText(/1 file · 3 pages/)).toBeVisible();
});
