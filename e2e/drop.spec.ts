import type { Page } from '@playwright/test';
import { expect, makePdf, test } from './fixtures';

const rows = (page: Page) => page.locator('[data-ref="list"] > li');
const overlay = (page: Page) => page.locator('[data-drop-overlay]');

/** Fire a file drag over `selector` and, unless `drop` is false, the drop itself. */
async function dragFile(page: Page, selector: string, name: string, drop = true) {
  const bytes = [...(await makePdf(1))];
  await page.evaluate(
    ({ selector, name, bytes, drop }) => {
      const target = document.querySelector(selector);
      if (!target) throw new Error(`no ${selector}`);
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], name, { type: 'application/pdf' }));
      const fire = (type: string) =>
        target.dispatchEvent(
          new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }),
        );
      fire('dragenter');
      fire('dragover');
      if (drop) fire('drop');
    },
    { selector, name, bytes, drop },
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('files dropped anywhere on the page are added', async ({ page }) => {
  await dragFile(page, 'header', 'a.pdf', false);
  await expect(overlay(page)).toBeVisible();
  // Leaving the window without dropping hides the overlay again.
  await page.evaluate(() =>
    document
      .querySelector('header')
      ?.dispatchEvent(
        new DragEvent('dragleave', { bubbles: true, dataTransfer: new DataTransfer() }),
      ),
  );
  await expect(overlay(page)).toBeHidden();

  await dragFile(page, 'header', 'a.pdf');
  await expect(rows(page)).toHaveCount(1);
  await dragFile(page, '[data-ref="list"]', 'b.pdf');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).last()).toContainText('b.pdf');
  await expect(overlay(page)).toBeHidden();
});

test('a drag without files is left alone', async ({ page }) => {
  const handled = await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'hello');
    const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data });
    document.querySelector('main')?.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(handled).toBe(false);
  await expect(rows(page)).toHaveCount(0);
});
