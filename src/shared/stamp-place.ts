/** Where a signature or stamp goes, as the reader sees the page. */
export type StampSpot = 'bottom-right' | 'bottom-left' | 'bottom-center' | 'top-right';

/** Room between the image and the page's edges, in points (half an inch). */
const MARGIN = 36;

/**
 * Lower-left corner, width and height (points, from the bottom left) of an image `ratio` times
 * as wide as tall on a page shown `width` × `height`, `size` of the page's width wide. Shared by
 * the PDF and the preview, so the preview shows the spot the PDF gets.
 */
export function placeStamp(
  shown: { readonly width: number; readonly height: number },
  ratio: number,
  spot: StampSpot,
  size: number,
): { u: number; v: number; width: number; height: number } {
  const room = {
    width: Math.max(1, shown.width - 2 * MARGIN),
    height: Math.max(1, shown.height - 2 * MARGIN),
  };
  // Never wider or taller than the page inside its margins.
  const width = Math.min(Math.max(0, size) * shown.width, room.width, room.height * ratio);
  const height = width / ratio;
  const u =
    spot === 'bottom-left'
      ? MARGIN
      : spot === 'bottom-center'
        ? (shown.width - width) / 2
        : shown.width - MARGIN - width;
  const v = spot === 'top-right' ? shown.height - MARGIN - height : MARGIN;
  return { u, v, width, height };
}
