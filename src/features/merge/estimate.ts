/** Words for the size estimate and for what "Make it smaller" can act on. Pure; no DOM. */
import { formatBytes } from '@shared';
import type { SizeEstimate } from './state';

/** Images at least this share of the result: shrinking them makes a real difference. */
const MOSTLY_IMAGES = 0.5;
/** Below this share there's little for the option to work on. */
const FEW_IMAGES = 0.15;

/** "about 12 MB", or null before there's anything to estimate. */
export function estimateText({ total }: SizeEstimate): string | null {
  return total > 0 ? `about ${formatBytes(Math.round(total))}` : null;
}

/** How much "Make it smaller" can do for these files, judged by their share of images. */
export function shrinkAdvice({ total, images }: SizeEstimate): string | null {
  if (total <= 0) return null;
  const share = images / total;
  const amount = `Images are ${formatBytes(Math.round(images))} of the ${formatBytes(Math.round(total))}`;
  if (share >= MOSTLY_IMAGES) return `${amount}, so this can help a lot.`;
  if (share >= FEW_IMAGES) return `${amount}, so this can help a bit.`;
  return 'Mostly text and fonts, so this won’t change much.';
}
