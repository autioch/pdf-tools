import { expect, test } from './fixtures';

test('says so in a browser too old for the tool', async ({ page }) => {
  await page.addInitScript(() => {
    // An old browser: no OffscreenCanvas.
    Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  });
  await page.goto('/');
  await expect(
    page.getByText('This browser is too old for this tool. Try a current version of Chrome'),
  ).toBeVisible();
  await expect(page.locator('[data-ref="dropzone"]')).toBeHidden();
  await expect(page.locator('[data-ref="form"]')).toBeHidden();
});

test('shows the drop zone in a current browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-ref="dropzone"]')).toBeVisible();
  await expect(page.getByText('This browser is too old for this tool.')).toBeHidden();
});

test('shows the result settings before any file is added, with Save off until then', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Save as' })).toBeVisible();
  await expect(page.getByLabel('Output file name')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText('Add files first.');
  await expect(page.locator('[data-ref="list"]')).toBeHidden();
});
