/**
 * Delegated event listener: calls `handler` with the closest ancestor of the event
 * target matching `selector` (within `root`). Returns an unsubscribe function.
 */
export function delegate<K extends keyof HTMLElementEventMap>(
  root: HTMLElement,
  type: K,
  selector: string,
  handler: (event: HTMLElementEventMap[K], match: HTMLElement) => void,
): () => void {
  const listener = (event: HTMLElementEventMap[K]) => {
    if (!(event.target instanceof Element)) return;
    const match = event.target.closest<HTMLElement>(selector);
    if (match && root.contains(match)) handler(event, match);
  };
  root.addEventListener(type, listener);
  return () => root.removeEventListener(type, listener);
}
