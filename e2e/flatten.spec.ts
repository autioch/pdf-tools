import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { expect, test, openMoreSettings } from './fixtures';

/** A filled-in form: one text field and a ticked box. */
async function filledForm(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 200]);
  const form = doc.getForm();
  const name = form.createTextField('name');
  name.setText('Ann Smith');
  name.addToPage(page, { x: 20, y: 120, width: 200, height: 30 });
  const agree = form.createCheckBox('agree');
  agree.addToPage(page, { x: 20, y: 40, width: 30, height: 30 });
  agree.check();
  return Buffer.from(await doc.save());
}

test('flattens a filled-in form so its fields become part of the page', async ({ page }) => {
  await page.goto('/');
  await page
    .locator('[data-ref="input"]')
    .setInputFiles({ name: 'form.pdf', mimeType: 'application/pdf', buffer: await filledForm() });
  await expect(page.getByText('1 file · 1 page')).toBeVisible();
  await openMoreSettings(page);
  await page.getByRole('checkbox', { name: 'Flatten forms and notes' }).check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save PDF' }).click(),
  ]);

  const report = page.getByRole('heading', { name: 'What’s in the new file' }).locator('..');
  const fields = report
    .getByRole('term')
    .filter({ hasText: /^Form fields$/ })
    .locator('+ dd');
  await expect(fields).toHaveText('None');
  await expect(
    report
      .getByRole('term')
      .filter({ hasText: /^Text you can search$/ })
      .locator('+ dd'),
  ).toHaveText('On every page');

  const doc = await PDFDocument.load(await readFile(await download.path()));
  expect(doc.catalog.has(PDFName.of('AcroForm'))).toBe(false);
  expect(doc.getPage(0).node.has(PDFName.of('Annots'))).toBe(false);
});
