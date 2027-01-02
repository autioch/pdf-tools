import { PDFDocument, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { expect, openMoreSettings, pdfFile, test } from './fixtures';

/** A page of text with a signature field holding a signature, as signing tools leave it. */
async function signedPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([200, 200]).drawText('Signed', { x: 20, y: 100, font });
  const signature = doc.context.register(
    doc.context.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached' }),
  );
  const field = doc.context.register(
    doc.context.obj({ FT: 'Sig', T: PDFString.of('Signature1'), V: signature }),
  );
  doc.catalog.set(PDFName.of('AcroForm'), doc.context.obj({ Fields: [field], SigFlags: 3 }));
  return Buffer.from(await doc.save());
}

test('reports what’s in the merged file, and that signatures don’t carry over', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([
      await pdfFile('blank.pdf', 2),
      { name: 'deal.pdf', mimeType: 'application/pdf', buffer: await signedPdf() },
    ]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  await openMoreSettings(page);
  await page.getByLabel('Author', { exact: true }).fill('Ann');
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  await expect(page.getByRole('status')).toContainText(
    '“deal.pdf” was digitally signed. Signatures don’t carry over',
  );
  const report = page.getByRole('heading', { name: 'What’s in the new file' }).locator('..');
  await expect(report).toBeVisible();
  const value = (label: string) =>
    report
      .getByRole('term')
      .filter({ hasText: new RegExp(`^${label}$`) })
      .locator('+ dd');
  await expect(value('Pages')).toHaveText('3');
  await expect(value('Author')).toHaveText('Ann');
  await expect(value('Text you can search')).toHaveText('On 1 of 3 pages');
  await expect(value('Password')).toHaveText('None');
  await expect(value('Scripts or attachments')).toHaveText('None');

  // Changing anything hides the report of the file saved before.
  await page.getByRole('button', { name: /Remove: blank\.pdf/ }).click();
  await expect(report).toBeHidden();
});
