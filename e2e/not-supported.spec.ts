import { expect, expectAccessible, test } from './fixtures';

test('the not-supported page lists what the site leaves out, by topic', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Site' })
    .getByRole('link', { name: 'Not supported' })
    .click();
  await expect(page).toHaveTitle('What it doesn’t do · PDF Tools');
  for (const name of [
    'Files it won’t open',
    'Changes it won’t make',
    'Signatures',
    'Extras it leaves out',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expectAccessible(page);
});

test('the how-it-works and about pages point to it', async ({ page }) => {
  for (const path of ['/how-it-works/', '/about/']) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: /doesn’t do, and why/ })).toHaveAttribute(
      'href',
      '/not-supported/',
    );
  }
});
