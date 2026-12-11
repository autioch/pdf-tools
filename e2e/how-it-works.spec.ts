import { expect, expectAccessible, test } from './fixtures';

test('the how-it-works page is linked from the footer and covers every tool', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Site' })
    .getByRole('link', { name: 'How it works' })
    .click();
  await expect(page).toHaveTitle('How it works · PDF Tools');
  for (const name of [
    'Merging',
    'Splitting',
    'Pages as images',
    'Choosing and turning pages',
    'Passwords',
    'Making files smaller',
    'Text recognition',
    'Signatures and stamps',
    'Watermarks',
    'Flattening forms and notes',
    'What “Other” means in a file’s size',
    'Working offline',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expectAccessible(page);
});
