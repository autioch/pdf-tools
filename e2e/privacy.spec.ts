import { expect, expectAccessible, test } from './fixtures';

test('the privacy page explains where files go and how to check it', async ({ page }) => {
  await page.goto('/privacy/');
  await expect(page).toHaveTitle('Privacy · PDF Tools');
  await expect(page.getByText(/Last updated/)).toBeVisible();
  for (const name of [
    'Your files',
    'What the host sees',
    'Who is responsible',
    'Your rights',
    'No cookies or analytics',
    'The offline copy',
    'Check it yourself',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expectAccessible(page);
});

test('the page states the CSP rule the site is really served with', async ({ page }) => {
  const response = await page.goto('/privacy/');
  expect(response?.headers()['content-security-policy']).toContain("connect-src 'self'");
  await expect(page.locator('code', { hasText: "connect-src 'self'" })).toBeVisible();
});

test('the site stores no cookies and nothing in local storage', async ({ page, context }) => {
  await page.goto('/');
  await page.goto('/privacy/');
  expect(await context.cookies()).toEqual([]);
  const stored = await page.evaluate(() => [localStorage.length, sessionStorage.length]);
  expect(stored).toEqual([0, 0]);
});
