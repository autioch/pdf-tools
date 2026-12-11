import { expect, expectAccessible, test } from './fixtures';

test('the FAQ answers the common questions and is linked from the footer', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'FAQ' }).click();
  await expect(page).toHaveTitle('FAQ · PDF Tools');
  for (const name of [
    'Is it free?',
    'Are my files uploaded?',
    'Is there a limit on file size or the number of files?',
    'Which files can I add?',
    'Can I use password-protected PDFs?',
    'Does it work offline?',
    'Which browsers work?',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expectAccessible(page);
});
