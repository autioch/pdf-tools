import { expect, test } from './fixtures';

test('the header and footer link to the content pages', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText([
    'Privacy',
    'About',
  ]);
  const nav = page.getByRole('navigation', { name: 'Site' });
  await expect(nav.getByRole('link')).toHaveText([
    'Help',
    'How it works',
    'FAQ',
    'PDF facts',
    'Terms',
    'Licenses',
    'Report a problem',
  ]);
  await expect(nav.getByRole('link', { name: 'Licenses' })).toHaveAttribute(
    'href',
    '/licenses.txt',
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
});

test('the about page links to the source and names the commit the page was built from', async ({
  page,
}) => {
  await page.goto('/about/');
  const technical = page.getByRole('region', { name: 'Technical details' });
  await expect(technical.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/autioch/pdf-tools',
  );
  const link = technical.getByRole('link', { name: /^built from [0-9a-f]{7}$/ });
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^https:\/\/github\.com\/autioch\/pdf-tools\/commit\/[0-9a-f]{40}$/);
  await expect(link).toHaveText(`built from ${href?.slice(-40, -33) ?? ''}`);
  await technical.getByRole('link', { name: 'changelog' }).click();
  await expect(page).toHaveURL(/\/changelog\/$/);
});
