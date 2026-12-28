import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/** Fire the event Chromium sends when the page can be installed, with a prompt we can watch. */
const offerInstall = (page: Page) =>
  page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => {
        document.documentElement.dataset['prompted'] = 'yes';
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(event);
  });

test.describe('install', () => {
  // When the service worker is ready, the page shows its offline line. That can move the
  // install button while it's being clicked (seen in Firefox), and these tests don't need it.
  test.use({ serviceWorkers: 'block' });

  test('offers an install button when the browser allows it', async ({ page }) => {
    await page.goto('/how-it-works/');
    const button = page.getByRole('button', { name: 'Install app' });
    await expect(button).toBeHidden();
    await expect(page.getByText('Add to Home Screen')).toBeHidden();

    await offerInstall(page);
    await expect(button).toBeVisible();
    await button.click();
    await expect(page.locator('html')).toHaveAttribute('data-prompted', 'yes');
    // The browser's offer is used up; it sends a new one if it may ask again.
    await expect(button).toBeHidden();
  });

  test('hides the button once the page is installed', async ({ page }) => {
    await page.goto('/how-it-works/');
    await offerInstall(page);
    const button = page.getByRole('button', { name: 'Install app' });
    await expect(button).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await expect(button).toBeHidden();
  });

  test.describe('on iPhone Safari', () => {
    test.use({ userAgent: IPHONE_SAFARI });

    test('explains how to add the page to the home screen', async ({ page }) => {
      await page.goto('/how-it-works/');
      await expect(
        page.getByText('To keep it on your home screen, tap Share, then “Add to Home Screen”.'),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Install app' })).toBeHidden();
    });
  });
});
