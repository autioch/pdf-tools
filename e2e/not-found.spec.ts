import { expect, expectAccessible, test } from './fixtures';

test('a missing address shows the 404 page with a way home', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle('Page not found · PDF Tools');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expectAccessible(page);

  await page.getByRole('main').getByRole('link', { name: 'Go to the home page' }).click();
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Merge, split and shrink PDFs without uploading them.',
    }),
  ).toBeVisible();
});
