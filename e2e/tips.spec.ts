import { expect, expectAccessible, test } from './fixtures';

test('the tips page is linked from the header as Help and covers each task', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Help' }).click();
  await expect(page).toHaveTitle('Tips · PDF Tools');
  for (const name of [
    'Remove a password you know',
    'Make a PDF smaller',
    'Scan paper to PDF with your phone',
    'Merge PDFs on a phone',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expectAccessible(page);
});

test('the tips name the controls the tool really has', async ({ page }) => {
  await page.goto('/tips/');
  const text = (await page.getByRole('main').textContent()) ?? '';
  await page.goto('/');
  for (const label of [
    'Make it smaller',
    'Keep diagrams and screenshots sharp',
    'Remove the restrictions',
  ]) {
    expect(text).toContain(label);
    await expect(page.getByText(label, { exact: false }).first()).toBeAttached();
  }
});
