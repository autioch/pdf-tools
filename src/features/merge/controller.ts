import { missingFeatures, ref } from '@lib/dom';
import { createMergeEngine, type MergeServices } from './engine';
import { createMergeView } from './view';

export interface MergeTool {
  destroy(): void;
}

/** Put the tool on a `[data-merge]` root element: the engine, and a view bound to it. */
export function mountMerge(root: HTMLElement, services: Partial<MergeServices> = {}): MergeTool {
  // Without these the tool would fail on the first file; say so up front instead.
  if (missingFeatures().length > 0) {
    ref(root, 'unsupported', HTMLElement).hidden = false;
    ref(root, 'result', HTMLElement).hidden = true;
    ref(root, 'dropzone', HTMLElement).hidden = true;
    return { destroy() {} };
  }
  const engine = createMergeEngine(services);
  const view = createMergeView(root, engine);
  const unsubscribe = engine.subscribe((state) => view.render(state));
  const unthumbnail = engine.onThumbnail((id, image) => view.showThumbnail(id, image));
  view.render(engine.get());

  return {
    destroy() {
      unsubscribe();
      unthumbnail();
      view.destroy();
      engine.destroy();
    },
  };
}
