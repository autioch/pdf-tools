import { expect, test } from './fixtures';

test('the footer links to the licenses and the source code', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Site' });
  await expect(nav.getByRole('link')).toHaveText(['Licenses', 'Source code']);
  await expect(nav.getByRole('link', { name: 'Licenses' })).toHaveAttribute(
    'href',
    '/licenses.txt',
  );
  await expect(nav.getByRole('link', { name: 'Source code' })).toHaveAttribute(
    'href',
    'https://github.com/autioch/pdf-tools',
  );
});
