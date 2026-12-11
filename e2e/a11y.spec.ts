import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, pdfFile, test } from './fixtures';

/** Fail on serious or critical issues; minor ones are reviewed by hand. */
async function expectAccessible(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const blocking = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${state}: ${v.id} ${v.help}\n` +
        v.nodes.map((n) => `  ${n.target.join(' ')}: ${n.failureSummary ?? ''}`).join('\n'),
    );
  expect(blocking).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test('every state of the merge tool is accessible', async ({ page }) => {
      // About eight axe runs: on CI's Firefox they can take longer than the default timeout.
      test.slow();
      await page.goto('/');
      await expectAccessible(page, 'empty');

      await page
        .locator('[data-ref="input"]')
        .setInputFiles([
          await pdfFile('a.pdf', 3),
          { name: 'bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('nope') },
        ]);
      await expect(page.getByText('This doesn’t look like a PDF or an image.')).toBeVisible();
      await expectAccessible(page, 'list with details and an error');

      await page.getByLabel('Pages to use: a.pdf').selectOption('only');
      await page.getByLabel('Page numbers: a.pdf').fill('9');
      await expect(page.getByText('There’s no page 9')).toBeVisible();
      await expectAccessible(page, 'invalid page selection');

      await page.getByLabel('Page numbers: a.pdf').fill('1-2');
      await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Save PDF' }).click(),
      ]);
      await expect(page.getByRole('status')).toContainText('Done!');
      await expectAccessible(page, 'done');

      await page.getByLabel('Make it smaller').check();
      await page.getByLabel('Protect with a password').check();
      await page.getByLabel('Separate PDFs in a ZIP').check();
      await page.getByLabel('How to split a.pdf').selectOption('ranges');
      await page.getByLabel('Pages for each PDF: a.pdf').fill('3');
      await expect(page.getByText('none of the pages you’re keeping')).toBeVisible();
      await expectAccessible(page, 'split into separate PDFs, with a mistake');
    });
  });
}
