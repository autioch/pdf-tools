// Stands in for `culori` in the PDF worker (see docs/pdf-libraries.md § Shims). pdf-lib uses it only
// in `colorString`, for SVG drawing, which we don't do. Hex and `rgb()` colors still parse; for
// anything else this returns undefined, and pdf-lib then throws "Unable to parse color".

interface Rgb {
  mode: 'rgb';
  r: number;
  g: number;
  b: number;
  alpha?: number;
}

const HEX = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const RGB = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

function fromHex(hex: string): Rgb {
  const full = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join('') : hex;
  const [r = 0, g = 0, b = 0, a] = (full.match(/../g) ?? []).map(
    (pair) => parseInt(pair, 16) / 255,
  );
  return a === undefined ? { mode: 'rgb', r, g, b } : { mode: 'rgb', r, g, b, alpha: a };
}

function parse(color: string): Rgb | undefined {
  const text = color.trim();
  const hex = HEX.exec(text)?.[1];
  if (hex !== undefined) return fromHex(hex);
  const match = RGB.exec(text);
  if (!match) return undefined;
  const [r = 0, g = 0, b = 0] = match.slice(1, 4).map((value) => Number(value) / 255);
  return match[4] === undefined
    ? { mode: 'rgb', r, g, b }
    : { mode: 'rgb', r, g, b, alpha: Number(match[4]) };
}

export function converter(mode: string): (color: string) => Rgb | undefined {
  if (mode !== 'rgb') throw new Error(`Only rgb colors are supported, not ${mode}`);
  return parse;
}
