import { expect, test } from './fixtures';

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('says the tool needs JavaScript instead of showing a drop zone that does nothing', async ({
    page,
  }) => {
    await page.goto('/');
    // Playwright only stops scripts from running; the parser still reads <noscript> as raw text,
    // so check its text rather than whether it shows (in a browser with JavaScript off it does).
    expect(await page.locator('noscript').textContent()).toContain('This tool needs JavaScript.');
    await expect(page.getByText('Drop PDF files or images here')).toBeHidden();
  });
});

test('shows the drop zone, not the message, with JavaScript', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Drop PDF files or images here')).toBeVisible();
  await expect(page.getByText('This tool needs JavaScript.')).toBeHidden();
});
