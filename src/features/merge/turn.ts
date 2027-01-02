/** Turning a drawn page on screen, to show how it will be saved. */

/**
 * Show a page image turned clockwise by `turn` degrees, set through CSSOM (the CSP forbids style
 * attributes). With `shrink`, a sideways page is scaled down to stay inside the box the upright
 * one filled; tiles don't need it, because their square box fits either way.
 */
export function turnImage(canvas: HTMLCanvasElement, turn: number, shrink = false): void {
  canvas.dataset['turn'] = String(turn);
  const fit = Math.min(canvas.width, canvas.height) / Math.max(canvas.width, canvas.height);
  const scale = shrink && turn % 180 !== 0 ? ` scale(${fit})` : '';
  canvas.style.transform = turn ? `rotate(${turn}deg)${scale}` : '';
}
