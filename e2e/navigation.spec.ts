import { expect, test } from './fixtures';

test('the footer links to every page, the licenses and the source code', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Site' });
  await expect(nav.getByRole('link')).toHaveText([
    'Privacy',
    'About',
    'FAQ',
    'Tips',
    'PDF facts',
    'How it works',
    'Not supported',
    'Changelog',
    'Terms',
    'Licenses',
    'Source code',
  ]);
  await expect(nav.getByRole('link', { name: 'Licenses' })).toHaveAttribute(
    'href',
    '/licenses.txt',
  );
  await expect(nav.getByRole('link', { name: 'Source code' })).toHaveAttribute(
    'href',
    'https://github.com/autioch/pdf-tools',
  );
});

test('the header links to the privacy page, marked as current there', async ({ page }) => {
  await page.goto('/');
  const main = page.getByRole('navigation', { name: 'Main' });
  await main.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Privacy' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Privacy' }),
  ).toHaveAttribute('aria-current', 'page');
});

test('the footer names the commit the page was built from', async ({ page }) => {
  await page.goto('/');
  const link = page.getByRole('contentinfo').getByRole('link', { name: /^commit [0-9a-f]{7}$/ });
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^https:\/\/github\.com\/autioch\/pdf-tools\/commit\/[0-9a-f]{40}$/);
  await expect(link).toHaveText(`commit ${href?.slice(-40, -33) ?? ''}`);
});
