import { expect, expectAccessible, test } from './fixtures';

test('the changelog is linked from the about page and lists changes by date', async ({ page }) => {
  await page.goto('/about/');
  await page.getByRole('link', { name: 'changelog' }).click();
  await expect(page).toHaveTitle('Changelog · PDF Tools');
  await expect(page.getByRole('heading', { level: 1, name: 'Changelog' })).toBeVisible();
  // Dated sections, newest first.
  const dates = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(dates.length).toBeGreaterThan(0);
  for (const date of dates) expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect([...dates].sort().reverse()).toEqual(dates);
  await expectAccessible(page);
});
