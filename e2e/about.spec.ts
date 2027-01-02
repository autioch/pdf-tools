import { expect, expectAccessible, offlineReady, test } from './fixtures';

test('the about page says who makes the site, why and how', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About' }).click();
  await expect(page).toHaveTitle('About · PDF Tools');
  await expect(page.getByRole('link', { name: 'Jakub' })).toHaveAttribute(
    'href',
    'https://github.com/autioch',
  );
  for (const name of ['Why it exists', 'How it works', 'What it doesn’t do', 'Technical details']) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await page.getByRole('link', { name: 'privacy page' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
});

test('the how-it-works page points to what the site doesn’t do', async ({ page }) => {
  await page.goto('/how-it-works/');
  // The offline notes above the link show once the service worker is in, moving the link
  // (Q20); wait for them, or the click can land where the link was.
  await offlineReady(page);
  await expect(page.getByText('Works offline: this browser now keeps a copy')).toBeVisible();
  await page.getByRole('link', { name: 'What it doesn’t do, and why' }).click();
  await expect(page).toHaveURL(/\/about\/#not-supported$/);
  await expect(
    page.getByRole('heading', { level: 2, name: 'What it doesn’t do' }),
  ).toBeInViewport();
});

test('the about page is accessible', async ({ page }) => {
  await page.goto('/about/');
  await expectAccessible(page);
});
