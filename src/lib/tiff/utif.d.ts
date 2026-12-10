// The parts of utif (https://github.com/photopea/UTIF.js) we use. It ships no types, and it is
// CommonJS that fills in its exports at run time, so it is imported as a default export.
declare module 'utif' {
  /** One image file directory: tags as `t<number>` arrays, plus the decoded fields. */
  export interface Ifd {
    [tag: `t${number}`]: number[] | string[] | undefined;
    width?: number;
    height?: number;
    data?: Uint8Array;
  }
  /** pdf.js's JPEG decoder, minified; `B` is its `colorTransform` option (-1: decide). */
  interface JpegDecoder {
    B: number;
  }
  interface Utif {
    JpegDecoder: new () => JpegDecoder;
    decode(buffer: ArrayBufferLike): Ifd[];
    decodeImage(buffer: ArrayBufferLike, ifd: Ifd, ifds?: Ifd[]): void;
    toRGBA8(ifd: Ifd): Uint8Array<ArrayBuffer>;
    encodeImage(
      rgba: Uint8Array,
      width: number,
      height: number,
      metadata?: Record<string, unknown>,
    ): ArrayBuffer;
    encode(ifds: Record<string, unknown>[]): ArrayBuffer;
  }
  const UTIF: Utif;
  export default UTIF;
}
