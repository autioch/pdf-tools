import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

test('the research notes are unlisted, script-free and accessible', async ({ page }) => {
  await page.goto('/research/');
  await expect(page.getByRole('heading', { name: 'Other PDF tools', level: 1 })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('script')).toHaveCount(0);
  await expect(page.getByRole('rowheader', { name: /PDF24 Tools/ })).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});

test('nothing links to the research notes', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('a[href*="research"]')).toHaveCount(0);
});
