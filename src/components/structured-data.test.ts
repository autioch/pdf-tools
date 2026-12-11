import { describe, expect, it } from 'vitest';
import { jsonLd, WEB_APPLICATION } from './structured-data';

describe('jsonLd', () => {
  it('escapes < so the data cannot close its script element', () => {
    const out = jsonLd({ name: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script>' });
  });

  it('describes the home page as a free web application', () => {
    const data = JSON.parse(jsonLd(WEB_APPLICATION));
    expect(data['@type']).toBe('WebApplication');
    expect(data.url).toBe('https://pdf.jakub.page/');
    expect(data.offers.price).toBe('0');
  });
});
