/** A parsed ToUnicode CMap: character codes to Unicode text. */
export interface ToUnicodeMap {
  /** Bytes per character code (1 for simple fonts, usually 2 for composite fonts). */
  readonly codeLength: number;
  readonly map: ReadonlyMap<number, string>;
}

const hexToNumber = (hex: string) => parseInt(hex, 16);

/** Decode a UTF-16BE hex string (CMap destination) into text. */
function utf16(hex: string): string {
  const units: number[] = [];
  for (let i = 0; i + 4 <= hex.length; i += 4) units.push(hexToNumber(hex.slice(i, i + 4)));
  if (hex.length === 2) units.push(hexToNumber(hex));
  return String.fromCharCode(...units);
}

/** Guards against hostile ranges like <0000> <FFFFFFFF>. */
const MAX_RANGE = 0xffff;

/** Parse the bfchar/bfrange sections of a ToUnicode CMap. Unknown syntax is ignored. */
export function parseToUnicode(source: string): ToUnicodeMap {
  const map = new Map<number, string>();

  const codespace = /begincodespacerange\s*<([0-9a-fA-F]+)>/.exec(source);
  const codeLength = codespace?.[1] ? Math.max(1, Math.ceil(codespace[1].length / 2)) : 2;

  for (const block of source.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, src, dst] of (block[1] ?? '').matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) {
      if (src !== undefined && dst !== undefined) map.set(hexToNumber(src), utf16(dst));
    }
  }

  for (const block of source.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const body = block[1] ?? '';
    const ranges = body.matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g,
    );
    for (const [, lo, hi, start, list] of ranges) {
      if (lo === undefined || hi === undefined) continue;
      const from = hexToNumber(lo);
      const to = Math.min(hexToNumber(hi), from + MAX_RANGE);
      if (start !== undefined) {
        // Increment the last UTF-16 unit of the destination across the range.
        const base = hexToNumber(start.slice(-4));
        const prefix = start.length > 4 ? utf16(start.slice(0, -4)) : '';
        for (let code = from; code <= to; code++) {
          map.set(code, prefix + String.fromCharCode(base + code - from));
        }
      } else if (list !== undefined) {
        const items = [...list.matchAll(/<([0-9a-fA-F]*)>/g)].map((m) => utf16(m[1] ?? ''));
        items.forEach((text, index) => {
          if (from + index <= to) map.set(from + index, text);
        });
      }
    }
  }

  return { codeLength, map };
}
