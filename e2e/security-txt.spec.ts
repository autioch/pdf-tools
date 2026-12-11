import { expect, test } from './fixtures';

const DAY = 24 * 60 * 60 * 1000;

test('security.txt follows RFC 9116 and has not run out', async ({ page }) => {
  const response = await page.request.get('/.well-known/security.txt');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toBe('text/plain; charset=utf-8');
  const fields = new Map(
    (await response.text())
      .trim()
      .split('\n')
      .map((line) => {
        const at = line.indexOf(': ');
        return [line.slice(0, at), line.slice(at + 2)] as const;
      }),
  );
  expect(fields.get('Contact')).toBe(
    'https://github.com/autioch/pdf-tools/security/advisories/new',
  );
  expect(fields.get('Canonical')).toBe('https://pdf.jakub.page/.well-known/security.txt');
  expect(fields.get('Preferred-Languages')).toBe('en, pl');

  // A reminder with a month to spare: set Expires one year ahead again (RFC 9116 asks for less than a year).
  const expires = Date.parse(fields.get('Expires') ?? '');
  expect(expires - Date.now(), 'Expires is less than 30 days away').toBeGreaterThan(30 * DAY);
  expect(expires - Date.now(), 'Expires is more than a year away').toBeLessThan(366 * DAY);
});
