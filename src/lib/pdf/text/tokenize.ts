/** Tokens of a PDF content stream, as far as text extraction needs them. */
export type Token =
  | { readonly type: 'number'; readonly value: number }
  | { readonly type: 'string'; readonly value: Uint8Array }
  | { readonly type: 'name'; readonly value: string }
  | { readonly type: 'operator'; readonly value: string }
  | { readonly type: 'arrayStart' | 'arrayEnd' | 'dictStart' | 'dictEnd' };

const WHITESPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIMITERS = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]);
const isRegular = (byte: number) => !WHITESPACE.has(byte) && !DELIMITERS.has(byte);

const ESCAPES: Record<number, number> = {
  0x6e: 0x0a, // \n
  0x72: 0x0d, // \r
  0x74: 0x09, // \t
  0x62: 0x08, // \b
  0x66: 0x0c, // \f
};

/** Tokenize a content stream. Unknown or malformed input is skipped, never thrown on. */
export function* tokenize(bytes: Uint8Array): Generator<Token> {
  let i = 0;
  const n = bytes.length;
  const at = (index: number) => bytes[index] ?? -1;

  while (i < n) {
    const byte = at(i);
    if (WHITESPACE.has(byte)) {
      i += 1;
    } else if (byte === 0x25) {
      // % comment to end of line
      while (i < n && at(i) !== 0x0a && at(i) !== 0x0d) i += 1;
    } else if (byte === 0x28) {
      const out: number[] = [];
      let depth = 1;
      i += 1;
      while (i < n && depth > 0) {
        const c = at(i);
        if (c === 0x5c) {
          const next = at(i + 1);
          if (next >= 0x30 && next <= 0x37) {
            let octal = '';
            let j = i + 1;
            while (j < i + 4 && at(j) >= 0x30 && at(j) <= 0x37)
              octal += String.fromCharCode(at(j++));
            out.push(parseInt(octal, 8) & 0xff);
            i = j;
            continue;
          }
          if (next === 0x0d || next === 0x0a) {
            i += next === 0x0d && at(i + 2) === 0x0a ? 3 : 2;
            continue;
          }
          out.push(ESCAPES[next] ?? next);
          i += 2;
          continue;
        }
        if (c === 0x28) depth += 1;
        if (c === 0x29) depth -= 1;
        if (depth > 0) out.push(c);
        i += 1;
      }
      yield { type: 'string', value: Uint8Array.from(out) };
    } else if (byte === 0x3c && at(i + 1) === 0x3c) {
      i += 2;
      yield { type: 'dictStart' };
    } else if (byte === 0x3e && at(i + 1) === 0x3e) {
      i += 2;
      yield { type: 'dictEnd' };
    } else if (byte === 0x3c) {
      let hex = '';
      i += 1;
      while (i < n && at(i) !== 0x3e) {
        const c = at(i++);
        if (!WHITESPACE.has(c)) hex += String.fromCharCode(c);
      }
      i += 1;
      if (hex.length % 2) hex += '0';
      const out = new Uint8Array(hex.length / 2);
      for (let k = 0; k < out.length; k++) out[k] = parseInt(hex.slice(k * 2, k * 2 + 2), 16) || 0;
      yield { type: 'string', value: out };
    } else if (byte === 0x5b) {
      i += 1;
      yield { type: 'arrayStart' };
    } else if (byte === 0x5d) {
      i += 1;
      yield { type: 'arrayEnd' };
    } else if (byte === 0x2f) {
      let value = '';
      i += 1;
      while (i < n && isRegular(at(i))) value += String.fromCharCode(at(i++));
      yield { type: 'name', value };
    } else if (isRegular(byte)) {
      let word = '';
      while (i < n && isRegular(at(i))) word += String.fromCharCode(at(i++));
      const number = Number(word);
      if (word !== '' && !Number.isNaN(number) && /^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
        yield { type: 'number', value: number };
      } else if (word === 'ID') {
        // Inline image data is binary: skip to the "EI" operator that ends it.
        i += 1;
        while (i < n && !(at(i) === 0x45 && at(i + 1) === 0x49 && WHITESPACE.has(at(i - 1))))
          i += 1;
        i += 2;
      } else {
        yield { type: 'operator', value: word };
      }
    } else {
      i += 1; // stray delimiter, e.g. ')' or '{'
    }
  }
}
