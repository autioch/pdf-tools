import { describe, expect, it } from 'vitest';
import { parseToUnicode } from './cmap';
import { tokenize } from './tokenize';

const bytes = (s: string) => new TextEncoder().encode(s);
const decode = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('tokenize', () => {
  it('reads strings, numbers, names, arrays and operators', () => {
    const tokens = [...tokenize(bytes('BT /F1 12 Tf (Hi \\(there\\)) Tj [(A) -250 <4243>] TJ ET'))];
    expect(tokens.map((t) => t.type)).toEqual([
      'operator',
      'name',
      'number',
      'operator',
      'string',
      'operator',
      'arrayStart',
      'string',
      'number',
      'string',
      'arrayEnd',
      'operator',
      'operator',
    ]);
    const strings = tokens.flatMap((t) => (t.type === 'string' ? [decode(t.value)] : []));
    expect(strings).toEqual(['Hi (there)', 'A', 'BC']);
  });

  it('handles octal escapes and nested parentheses', () => {
    const [token] = [...tokenize(bytes('(a\\101(b)c)'))];
    expect(token?.type === 'string' && decode(token.value)).toBe('aA(b)c');
  });

  it('skips inline image data and comments', () => {
    const ops = [...tokenize(bytes('% comment\nBI /W 1 ID \u0000ÿ(junk EI Q'))]
      .filter((t) => t.type === 'operator')
      .map((t) => (t.type === 'operator' ? t.value : ''));
    expect(ops).toEqual(['BI', 'Q']);
  });
});

describe('parseToUnicode', () => {
  const cmap = `
    begincodespacerange <0000> <FFFF> endcodespacerange
    2 beginbfchar <0003> <0020> <0024> <0041> endbfchar
    2 beginbfrange <0044> <0046> <0061> <0050> <0051> [<017C> <0105>] endbfrange`;

  it('maps bfchar and both bfrange forms', () => {
    const { codeLength, map } = parseToUnicode(cmap);
    expect(codeLength).toBe(2);
    expect(map.get(0x03)).toBe(' ');
    expect(map.get(0x24)).toBe('A');
    expect([0x44, 0x45, 0x46].map((c) => map.get(c))).toEqual(['a', 'b', 'c']);
    expect([0x50, 0x51].map((c) => map.get(c))).toEqual(['ż', 'ą']);
  });

  it('caps absurd ranges', () => {
    const { map } = parseToUnicode('beginbfrange <00000000> <FFFFFFFF> <0041> endbfrange');
    expect(map.size).toBeLessThanOrEqual(0x10000);
  });
});
