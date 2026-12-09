import { describe, expect, it } from 'vitest';
import { createZip, officeKind } from './index';

const encode = (text: string) => new TextEncoder().encode(text);

const zip = (...names: string[]) =>
  new Blob([createZip(names.map((name) => ({ name, data: encode('<x/>') })))]);

describe('officeKind', () => {
  it.each([
    ['word/document.xml', 'word'],
    ['xl/workbook.xml', 'excel'],
    ['ppt/presentation.xml', 'powerpoint'],
  ] as const)('finds Office Open XML by its %s part', async (part, kind) => {
    expect(await officeKind(zip('[Content_Types].xml', '_rels/.rels', part))).toBe(kind);
  });

  it('finds a part that comes after the first 64 KB of a large file', async () => {
    const filler = { name: 'media/big.bin', data: new Uint8Array(400 * 1024) };
    const parts = [{ name: '[Content_Types].xml', data: encode('<x/>') }, filler];
    const archive = createZip([...parts, { name: 'word/document.xml', data: encode('<x/>') }]);
    expect(await officeKind(new Blob([archive]))).toBe('word');
  });

  it('finds OpenDocument by its mimetype entry', async () => {
    const odt = createZip([
      { name: 'mimetype', data: encode('application/vnd.oasis.opendocument.text') },
      { name: 'content.xml', data: encode('<x/>') },
    ]);
    expect(await officeKind(new Blob([odt]))).toBe('opendocument');
  });

  it('finds old binary Office files by their signature', async () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    expect(await officeKind(new Blob([ole]))).toBe('office');
  });

  it('ignores other ZIPs and other files', async () => {
    expect(await officeKind(zip('photos/a.jpg', 'notes.txt'))).toBeNull();
    expect(await officeKind(new Blob([encode('%PDF-1.7')]))).toBeNull();
    expect(await officeKind(new Blob([]))).toBeNull();
  });
});
