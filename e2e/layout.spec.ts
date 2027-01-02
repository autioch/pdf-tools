import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, pdfFile, readPdf, test } from './fixtures';

const input = (page: Page) => page.locator('[data-ref="input"]');
const panel = (page: Page) => page.locator('[data-ref="result"]');
const bar = (page: Page) => page.locator('[data-ref="save-bar"]');

async function manyFiles(page: Page, count: number) {
  await input(page).setInputFiles(
    await Promise.all(Array.from({ length: count }, (_, i) => pdfFile(`f${i + 1}.pdf`, 1))),
  );
  await expect(page.getByText(`${count} files · ${count} pages`)).toBeVisible();
}

test.describe('wide screen', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('puts the result beside the files, in view while the list scrolls', async ({ page }) => {
    await page.goto('/');
    await manyFiles(page, 12);
    const list = await page.locator('[data-ref="list"]').boundingBox();
    const result = await panel(page).boundingBox();
    if (!list || !result) throw new Error('no layout');
    expect(result.x).toBeGreaterThan(list.x + list.width);

    await page.getByText('Add more files').scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeInViewport();
    await expect(bar(page)).toBeHidden();
  });
});

test.describe('narrow screen', () => {
  test.use({ viewport: { width: 390, height: 700 } });

  test('keeps a save button at the foot of the screen while the panel’s is out of view', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(bar(page)).toBeHidden();
    await manyFiles(page, 8);
    const barButton = bar(page).getByRole('button', { name: 'Merge PDFs' });
    await expect(barButton).toBeVisible();
    await expect(barButton).toBeEnabled();

    // With the panel's own button on screen, there is only one.
    await panel(page).getByRole('button', { name: 'Merge PDFs' }).scrollIntoViewIfNeeded();
    await expect(bar(page)).toBeHidden();

    await page.evaluate(() => window.scrollTo(0, 0));
    const [download] = await Promise.all([page.waitForEvent('download'), barButton.click()]);
    expect((await readPdf(await readFile(await download.path()))).widths).toHaveLength(8);
    await expect(page.getByRole('status')).toContainText('Done!');
  });
});

test('tabs through the files before the result, skipping the drag handles', async ({ page }) => {
  await page.goto('/');
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeEnabled();
  await page.getByRole('button', { name: 'Clear all' }).focus();
  const order: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    order.push(
      await page.evaluate(() => {
        const active = document.activeElement;
        if (active instanceof HTMLInputElement) {
          return active.type === 'file' ? 'file' : (active.labels?.[0]?.textContent?.trim() ?? '');
        }
        return active?.getAttribute('aria-label') ?? active?.textContent?.trim() ?? '';
      }),
    );
  }
  expect(order.slice(0, 7)).toEqual([
    'Details: a.pdf',
    'Move down: a.pdf',
    'Remove: a.pdf',
    'Details: b.pdf',
    'Move up: b.pdf',
    'Remove: b.pdf',
    'file',
  ]);
  // After the files and "Add more files", the result panel starts with the kind of result.
  expect(order[7]).toBe('One PDF');
});

test('shows the tool from the first paint, so nothing moves when its script runs', async ({
  page,
  browserName,
}) => {
  // Only Chromium reports layout shifts to the page.
  test.skip(browserName !== 'chromium');
  // A phone, where the footer is in view and would move.
  await page.setViewportSize({ width: 412, height: 800 });
  // A slow connection: the script arrives well after the page is drawn.
  await page.route('**/_astro/Tool.astro_*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeDisabled();
  const shift = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        new PerformanceObserver((list) => {
          resolve(
            list
              .getEntries()
              .reduce(
                (sum, entry) => sum + ((entry as unknown as { value: number }).value ?? 0),
                0,
              ),
          );
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => resolve(0), 500);
      }),
  );
  expect(shift).toBeLessThan(0.01);
});
