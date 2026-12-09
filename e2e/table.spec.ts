import type { Page } from '@playwright/test';
import { expect, pdfFile, test } from './fixtures';

const rows = (page: Page) => page.locator('[data-ref="list"] > li');
const names = (page: Page) =>
  rows(page)
    .locator('[data-slot="name"]')
    .allTextContents()
    .then((all) => all.join(','));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([
      await pdfFile('a.pdf', 1),
      await pdfFile('b.pdf', 2),
      await pdfFile('c.pdf', 3),
    ]);
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByText('3 files · 6 pages')).toBeVisible();
});

test('shows files as table rows with a column per fact', async ({ page }) => {
  await expect(page.getByRole('radio', { name: 'Cards' })).toBeChecked();
  await page.getByText('Table', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Table' })).toBeChecked();

  const head = page.locator('[data-ref="list-head"]');
  await expect(head).toBeVisible();
  for (const label of ['File', 'Pages to use', 'How to split', 'Page size', 'Interactive']) {
    await expect(head.getByText(label, { exact: true })).toBeVisible();
  }

  // Each row lines up with the header: the same column starts at the same x on every row.
  const column = async (index: number, selector: string) =>
    (await rows(page).nth(index).locator(selector).boundingBox())?.x;
  const headX = (await head.getByText('Page size', { exact: true }).boundingBox())?.x;
  expect(await column(0, '[data-col="fact-pageSize"]')).toBe(headX);
  expect(await column(2, '[data-col="fact-pageSize"]')).toBe(headX);
  await expect(rows(page).first().locator('[data-slot="fact-pages"]')).toHaveText('1');

  // One row is one line of controls, not a card: the facts sit beside the name.
  const nameBox = await rows(page).first().locator('[data-slot="name"]').boundingBox();
  const pagesBox = await rows(page).first().locator('[data-col="pages"]').boundingBox();
  expect(pagesBox?.y).toBeCloseTo(nameBox?.y ?? 0, -1);

  await page.getByText('Cards', { exact: true }).click();
  await expect(head).toBeHidden();
});

test('reorders files from the table with buttons and the keyboard', async ({ page }) => {
  await page.getByText('Table', { exact: true }).click();

  await page.getByRole('button', { name: 'Move up: b.pdf' }).click();
  await expect.poll(() => names(page)).toBe('b.pdf,a.pdf,c.pdf');

  await page.getByRole('button', { name: 'Drag to reorder: c.pdf' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => names(page)).toBe('b.pdf,c.pdf,a.pdf');
  await expect(page.getByRole('button', { name: 'Drag to reorder: c.pdf' })).toBeFocused();

  await page.getByRole('button', { name: 'Remove: a.pdf' }).click();
  await expect(rows(page)).toHaveCount(2);
});

test('on a narrow screen the table scrolls inside its box, not the page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByText('Table', { exact: true }).click();

  const box = page.locator('[data-ref="list-box"]');
  expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
});
