import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, pdfFile, test } from '../fixtures';

const input = (page: Page) => page.locator('[data-ref="input"]');
const rows = (page: Page) => page.locator('[data-ref="list"] > li');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('protects the merged file with a password that opens it again', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  const password = page.getByLabel('Password for the saved file');
  await expect(password).toBeHidden();

  await page.getByLabel('Protect with a password').check();
  await expect(password).toBeFocused();
  await expect(
    page.getByText('Type a password, or the file will be saved without one.'),
  ).toBeVisible();

  await password.fill('zażółć 1');
  await expect(page.getByText('a lost password can’t be recovered')).toBeVisible();
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByLabel('Show', { exact: true }).check();
  await expect(password).toHaveAttribute('type', 'text');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  await expect(page.getByRole('status')).toContainText(
    'is in your downloads. It opens with your password.',
  );
  const bytes = await readFile(await download.path());
  expect(bytes.toString('latin1')).toContain('/Encrypt');

  // Opened again here, it asks for the password, and the right one unlocks all 3 pages.
  await page.getByRole('button', { name: 'Clear all' }).click();
  await input(page).setInputFiles({
    name: 'merged.pdf',
    mimeType: 'application/pdf',
    buffer: bytes,
  });
  await expect(rows(page).first()).toContainText(
    'Password-protected. Type the password to open it.',
  );
  await page.getByLabel('Password for merged.pdf').fill('zażółć 1');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(rows(page).first()).toContainText('Opened with your password.');
  await expect(page.getByText('1 file · 3 pages')).toBeVisible();
});

test('saves without a password when the field is left empty', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1)]);
  // Checking the box while the card still fills in can miss it as the form moves down.
  await expect(page.getByText('1 file · 1 page')).toBeVisible();
  await page.getByLabel('Protect with a password').check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save PDF' }).click(),
  ]);
  const bytes = await readFile(await download.path());
  expect(bytes.toString('latin1')).not.toContain('/Encrypt');
  await expect(page.getByRole('status')).not.toContainText('opens with your password');
});
