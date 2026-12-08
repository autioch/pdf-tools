/**
 * Show an `ImageBitmap` on a canvas through the `bitmaprenderer` context (no copy, no blob URL).
 * The canvas takes the bitmap's size, so CSS can scale it without distortion. Returns `false`
 * and frees the bitmap when the canvas can't show it.
 */
export function drawBitmap(canvas: HTMLCanvasElement, bitmap: ImageBitmap): boolean {
  const context = canvas.getContext('bitmaprenderer');
  if (!context) {
    bitmap.close();
    return false;
  }
  // The bitmap is drawn stretched to the canvas size, so match its shape first.
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  context.transferFromImageBitmap(bitmap);
  return true;
}
