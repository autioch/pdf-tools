/** schema.org data for the home page: what the app is, for search engines. */
export const WEB_APPLICATION = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'PDF Tools',
  url: 'https://pdf.jakub.page/',
  description:
    'Merge, split and shrink PDF files, choose and rotate pages, and make scans searchable, all in the browser. Files are never uploaded.',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
};

/**
 * JSON for a `<script type="application/ld+json">` block. `<` is escaped so no string in the
 * data can close the script element early.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}
