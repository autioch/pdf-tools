import { makeEncryptedPdf } from '../src/lib/pdf/test-utils';
import { expect, expectAccessible, openDetails, openMoreSettings, pdfFile, test } from './fixtures';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test('every state of the tool is accessible', async ({ page }) => {
      await page.goto('/');
      await expectAccessible(page, 'empty');

      await page.locator('[data-ref="input"]').setInputFiles([
        await pdfFile('a.pdf', 3),
        { name: 'bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('nope') },
        {
          name: 'locked.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from(await makeEncryptedPdf('secret')),
        },
      ]);
      await expect(page.getByText('This doesn’t look like a PDF or an image.')).toBeVisible();
      await expect(page.getByLabel('Password for locked.pdf')).toBeVisible();
      await expectAccessible(page, 'a file, an error and a password');

      await page.getByLabel('Make it smaller').check();
      await page.getByRole('button', { name: 'Remove: bad.pdf' }).click();
      await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
      await expectAccessible(page, 'smaller, with an offer to undo');

      await openDetails(page, 'a.pdf');
      await page.getByLabel('Pages to use: a.pdf').selectOption('only');
      await page.getByLabel('Page numbers: a.pdf').fill('9');
      await page.getByRole('button', { name: 'Show pages: a.pdf' }).click();
      await page.getByText('About this file').click();
      await expectAccessible(page, 'a file’s details, with pages to check');
      await page.getByLabel('Pages to use: a.pdf').selectOption('all');
      await page.getByLabel('Separate PDFs in a ZIP').check();
      await page.getByLabel('How to split: a.pdf').selectOption('ranges');
      await page.getByLabel('Pages for each PDF: a.pdf').fill('1; 9');
      await expectAccessible(page, 'separate PDFs, with a split to check');
      await page.getByLabel('One PDF').check();

      await openMoreSettings(page);
      await page.getByLabel('Margins').selectOption('add');
      await page.getByLabel('Margin on every side, in mm').fill('500');
      await page.getByLabel('Add a watermark').check();
      await page.getByLabel('Protect with a password').check();
      await expectAccessible(page, 'more settings, with a margin to check');
      await page.getByLabel('Margins').selectOption('');
      await page.getByLabel('Add a watermark').uncheck();
      await page.getByLabel('Protect with a password').uncheck();

      await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Save PDF' }).click(),
      ]);
      await expect(page.getByRole('status')).toContainText('Done!');
      await expectAccessible(page, 'done');
    });
  });
}
