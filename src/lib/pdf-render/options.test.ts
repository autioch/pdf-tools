import { describe, expect, it } from 'vitest';
import { documentOptions } from './options';

describe('documentOptions', () => {
  const options = documentOptions(new Uint8Array(1), 'https://pdf.jakub.page/_astro/x.js');

  it('turns off everything that could run code or load fonts from the system', () => {
    expect(options).toMatchObject({
      enableXfa: false,
      disableFontFace: true,
      useSystemFonts: false,
    });
  });

  it('loads assets only from our own origin, by absolute URL', () => {
    expect(options.standardFontDataUrl).toBe('https://pdf.jakub.page/pdfjs/standard_fonts/');
    expect(options.wasmUrl).toBe('https://pdf.jakub.page/pdfjs/wasm/');
    expect(options.cMapUrl).toBeUndefined();
    expect(options.iccUrl).toBeUndefined();
  });

  it('passes a password only when there is one', () => {
    expect(options).not.toHaveProperty('password');
    expect(documentOptions(new Uint8Array(1), 'https://x.test/', 'pw').password).toBe('pw');
  });
});
