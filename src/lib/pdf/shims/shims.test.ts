import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { converter } from './culori';
import { encode } from './html-entities';
import { NodeType, parse } from './node-html-better-parser';

// createRequire skips Vite's aliases, so these are the real packages the shims replace.
const require = createRequire(import.meta.url);
const real = {
  encode: (require('html-entities') as { encode: (text: string) => string }).encode,
  toRgb: (
    require('culori/require') as { converter: (mode: string) => (color: string) => unknown }
  ).converter('rgb'),
  NodeType: (require('node-html-better-parser') as { NodeType: Record<string, unknown> }).NodeType,
};

describe('html-entities shim', () => {
  it.each([
    'Quarterly report',
    'Smith & Sons <draft> "final" it’s',
    "O'Brien",
    'Zażółć gęślą jaźń ©',
    '',
  ])('encodes %j like the real package', (text) => {
    expect(encode(text)).toBe(real.encode(text));
  });
});

describe('culori shim', () => {
  const toRgb = converter('rgb');

  it.each(['#f00', '#FF8000', '#ff800080', '#abcd', 'rgb(10, 20, 30)', 'rgba(10,20,30,0.5)'])(
    'parses %s like the real package',
    (color) => {
      expect(toRgb(color)).toEqual(real.toRgb(color));
    },
  );

  it('returns nothing for colors it does not cover', () => {
    expect(toRgb('hsl(0, 100%, 50%)')).toBeUndefined();
    expect(toRgb('not a color')).toBeUndefined();
  });
});

describe('node-html-better-parser shim', () => {
  it('keeps the node type values', () => {
    expect({ ...NodeType }).toMatchObject({
      ELEMENT_NODE: real.NodeType['ELEMENT_NODE'],
      TEXT_NODE: real.NodeType['TEXT_NODE'],
      COMMENT_NODE: real.NodeType['COMMENT_NODE'],
    });
  });

  it('refuses to parse', () => {
    expect(() => parse()).toThrow('SVG and HTML drawing');
  });
});
