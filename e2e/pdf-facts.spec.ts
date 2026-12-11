import { expect, expectAccessible, test } from './fixtures';

test('the PDF facts page is linked from the footer and cites its sources', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Site' })
    .getByRole('link', { name: 'PDF facts' })
    .click();
  await expect(page).toHaveTitle('PDF facts · PDF Tools');
  for (const name of [
    'Where PDF comes from',
    'What’s inside a PDF',
    'Why a PDF can run scripts',
    'What PDF/A is for',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  // Every section links at least one source.
  for (const section of await page.getByRole('main').locator('section').all()) {
    await expect(section.locator('a[href^="https://"]').first()).toBeVisible();
  }
  await expectAccessible(page);
});
