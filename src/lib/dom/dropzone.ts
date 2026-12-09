export interface DropzoneOptions {
  onFiles: (files: File[]) => void;
  /** Class toggled on `element` while files are dragged over it. */
  activeClass?: string;
}

/**
 * Make `element` accept dropped files. Pass `document.documentElement` to take drops anywhere on
 * the page, so a file that misses a small box isn't opened by the browser in place of the page.
 * Returns a cleanup function.
 */
export function bindDropzone(element: HTMLElement, options: DropzoneOptions): () => void {
  const { onFiles, activeClass = 'is-dragging' } = options;
  let depth = 0; // dragenter/leave fire for children too

  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  const setActive = (active: boolean) => element.classList.toggle(activeClass, active);

  const onEnter = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth += 1;
    setActive(true);
  };
  const onOver = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };
  const onLeave = () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) setActive(false);
  };
  const onDrop = (event: DragEvent) => {
    depth = 0;
    setActive(false);
    if (!hasFiles(event)) return;
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length > 0) onFiles(files);
  };

  element.addEventListener('dragenter', onEnter);
  element.addEventListener('dragover', onOver);
  element.addEventListener('dragleave', onLeave);
  element.addEventListener('drop', onDrop);
  return () => {
    element.removeEventListener('dragenter', onEnter);
    element.removeEventListener('dragover', onOver);
    element.removeEventListener('dragleave', onLeave);
    element.removeEventListener('drop', onDrop);
  };
}
