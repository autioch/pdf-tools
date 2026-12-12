import { expect, expectAccessible, test } from './fixtures';

test('the terms page says what the site offers, what it promises and how to report a problem', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Terms' }).click();
  await expect(page).toHaveTitle('Terms of use · PDF Tools');
  for (const name of ['What the site offers', 'Your files', 'No warranty', 'Reporting a problem']) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'Open an issue on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/autioch/pdf-tools/issues/new/choose',
  );
  await expectAccessible(page);
});
