import { describe, expect, it } from 'vitest';
import { createZip, uniqueNames } from './zip';

interface ReadEntry {
  name: string;
  data: Uint8Array;
  crc: number;
  flags: number;
}

/** A minimal reader: walks the central directory and checks each local header against it. */
function readZip(zip: Uint8Array): ReadEntry[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries: ReadEntry[] = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const flags = view.getUint16(at + 8, true);
    expect(view.getUint16(at + 10, true)).toBe(0); // stored
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = decoder.decode(zip.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(offset, true)).toBe(0x04034b50);
    expect(view.getUint32(offset + 14, true)).toBe(crc);
    const start = offset + 30 + view.getUint16(offset + 26, true);
    entries.push({ name, data: zip.subarray(start, start + size), crc, flags });
    at += 46 + nameLength;
  }
  return entries;
}

describe('createZip', () => {
  it('round-trips names and contents', () => {
    const encoder = new TextEncoder();
    const zip = createZip([
      { name: 'hello.txt', data: encoder.encode('hello') },
      { name: 'zażółć gęślą.pdf', data: new Uint8Array([1, 2, 3]) },
      { name: 'empty', data: new Uint8Array() },
    ]);
    const entries = readZip(zip);
    expect(entries.map((entry) => entry.name)).toEqual(['hello.txt', 'zażółć gęślą.pdf', 'empty']);
    expect(new TextDecoder().decode(entries[0]?.data)).toBe('hello');
    expect([...(entries[1]?.data ?? [])]).toEqual([1, 2, 3]);
    expect(entries[2]?.data.length).toBe(0);
    expect(entries.every((entry) => entry.flags & 0x0800)).toBe(true);
  });

  it('numbers repeated names, so unzipping overwrites nothing', () => {
    const data = new Uint8Array([1]);
    const zip = createZip([
      { name: 'page.png', data },
      { name: 'page.png', data },
    ]);
    expect(readZip(zip).map((entry) => entry.name)).toEqual(['page.png', 'page (2).png']);
  });

  it('stores the standard CRC-32 of each file', () => {
    const zip = createZip([{ name: 'a', data: new TextEncoder().encode('hello') }]);
    expect(readZip(zip)[0]?.crc).toBe(0x3610a686);
    expect(readZip(createZip([{ name: 'b', data: new Uint8Array() }]))[0]?.crc).toBe(0);
  });

  it('writes an empty archive', () => {
    expect(readZip(createZip([]))).toEqual([]);
  });

  it('stamps the modification date in DOS format', () => {
    const zip = createZip(
      [{ name: 'a', data: new Uint8Array() }],
      new Date(2026, 11, 8, 13, 45, 30),
    );
    const view = new DataView(zip.buffer);
    expect(view.getUint16(10, true)).toBe((13 << 11) | (45 << 5) | 15);
    expect(view.getUint16(12, true)).toBe((46 << 9) | (12 << 5) | 8);
  });
});

describe('uniqueNames', () => {
  it('numbers repeats, ignoring letter case', () => {
    expect(uniqueNames(['a-p1.pdf', 'b-p1.pdf', 'A-p1.pdf', 'a-p1.pdf'])).toEqual([
      'a-p1.pdf',
      'b-p1.pdf',
      'A-p1 (2).pdf',
      'a-p1 (3).pdf',
    ]);
  });

  it('keeps any extension last', () => {
    expect(uniqueNames(['a-p1.jpg', 'a-p1.jpg'])).toEqual(['a-p1.jpg', 'a-p1 (2).jpg']);
  });
});
