/** A file to put in a ZIP archive. */
export interface ZipEntry {
  /** Path inside the archive; any Unicode is fine, it's stored as UTF-8. */
  readonly name: string;
  readonly data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** MS-DOS date and time, the only timestamp format plain ZIP headers have (local time). */
function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.min(Math.max(date.getFullYear(), 1980), 2107);
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/**
 * The names with repeats numbered ("a.pdf", "a (2).pdf"), ignoring letter case, since many
 * file systems do. Unzipping two entries with one name would overwrite the first.
 */
export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    let candidate = name;
    for (let copy = 2; used.has(candidate.toLowerCase()); copy++) {
      candidate = name.replace(/(\.\w+)?$/, ` (${copy})$1`);
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

const UTF8_NAMES = 0x0800;
const LOCAL_HEADER = 30;
const CENTRAL_HEADER = 46;
const END_RECORD = 22;

/**
 * Pack `entries` into a ZIP archive without compression (PDFs are compressed already). Repeated
 * names are numbered (see {@link uniqueNames}). No ZIP64: throws a `RangeError` past 65,535
 * files or 4 GB.
 */
export function createZip(
  entries: readonly ZipEntry[],
  modified: Date = new Date(),
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const stamp = dosDateTime(modified);
  const names = uniqueNames(entries.map((entry) => entry.name));
  const files = entries.map((entry, index) => ({
    name: encoder.encode(names[index] ?? entry.name),
    data: entry.data,
    crc: crc32(entry.data),
  }));
  const dataSize = files.reduce(
    (sum, file) => sum + LOCAL_HEADER + file.name.length + file.data.length,
    0,
  );
  const centralSize = files.reduce((sum, file) => sum + CENTRAL_HEADER + file.name.length, 0);
  const total = dataSize + centralSize + END_RECORD;
  if (files.length > 0xffff || total > 0xffffffff) {
    throw new RangeError('Too much data for one ZIP file.');
  }

  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (value: number) => {
    view.setUint16(at, value, true);
    at += 2;
  };
  const u32 = (value: number) => {
    view.setUint32(at, value, true);
    at += 4;
  };
  const bytes = (value: Uint8Array) => {
    out.set(value, at);
    at += value.length;
  };
  // Fields shared by local and central headers: flags, method (0 = stored), time, date, CRC, sizes.
  const common = (file: (typeof files)[number]) => {
    u16(UTF8_NAMES);
    u16(0);
    u16(stamp.time);
    u16(stamp.date);
    u32(file.crc);
    u32(file.data.length);
    u32(file.data.length);
    u16(file.name.length);
    u16(0);
  };

  const offsets: number[] = [];
  for (const file of files) {
    offsets.push(at);
    u32(0x04034b50);
    u16(10);
    common(file);
    bytes(file.name);
    bytes(file.data);
  }
  files.forEach((file, index) => {
    u32(0x02014b50);
    u16(20);
    u16(10);
    common(file);
    u16(0); // comment length
    u16(0); // disk number
    u16(0); // internal attributes
    u32(0); // external attributes
    u32(offsets[index] ?? 0);
    bytes(file.name);
  });
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(files.length);
  u16(files.length);
  u32(centralSize);
  u32(dataSize);
  u16(0);
  return out;
}
