import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

test('the footer links to the licenses of everything the site ships', async ({ page }) => {
  await page.goto('/');
  const link = page
    .getByRole('navigation', { name: 'Site' })
    .getByRole('link', { name: 'Licenses' });
  await expect(link).toHaveAttribute('href', '/licenses.txt');

  const response = await page.request.get('/licenses.txt');
  expect(response.headers()['content-type']).toContain('charset=utf-8');
  const text = await response.text();

  const pkg = JSON.parse(await readFile('package.json', 'utf8')) as {
    dependencies: Record<string, string>;
  };
  const shipped = Object.keys(pkg.dependencies).filter(
    (name) => !/^(astro|tailwindcss|@tailwindcss\/)/.test(name),
  );
  for (const name of [...shipped, 'tesseract.js-core', 'fflate']) {
    expect(text, name).toContain(`\n${name} `);
  }
  // Replaced by our shims in the build, so none of their code ships.
  for (const name of ['culori', 'html-entities', 'node-html-better-parser']) {
    expect(text, name).not.toContain(`\n${name} `);
  }
  for (const asset of ['Foxit', 'Liberation Sans', 'OpenJPEG', 'JBIG2', 'QCMS', 'Leptonica']) {
    expect(text, asset).toContain(asset);
  }
  expect(text).toContain('tessdata_best');
  expect(text).toContain('MIT License');
});
