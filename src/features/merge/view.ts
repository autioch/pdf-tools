import { bindDropzone, ref } from '@lib/dom';
import { estimateText } from './estimate';
import type { MergeActions } from './engine';
import { createFileLines } from './file-lines';
import { createSettingsView } from './settings-view';
import { estimateSize, readyItems, totalPages, type MergeState } from './state';
import { filesSummary, undoText } from './status-text';

export interface MergeView {
  render(state: MergeState): void;
  /** Draw a file's first-page thumbnail, or leave its box empty when there is none. */
  showThumbnail(id: string, bitmap: ImageBitmap | null): void;
  destroy(): void;
}

/** DOM rendering and event wiring for the tool. Holds no business state. */
export function createMergeView(root: HTMLElement, actions: MergeActions): MergeView {
  const el = {
    filesHead: ref(root, 'files-head', HTMLElement),
    summary: ref(root, 'summary', HTMLElement),
    clear: ref(root, 'clear', HTMLButtonElement),
    list: ref(root, 'list', HTMLOListElement),
    announce: ref(root, 'announce', HTMLElement),
    undo: ref(root, 'undo', HTMLElement),
    undoText: ref(root, 'undo-text', HTMLElement),
    undoButton: ref(root, 'undo-button', HTMLButtonElement),
    dropzone: ref(root, 'dropzone', HTMLElement),
    input: ref(root, 'input', HTMLInputElement),
    template: ref(root, 'line-template', HTMLTemplateElement),
    detailsTemplate: ref(root, 'details-template', HTMLTemplateElement),
  };
  // Hidden in the markup so that, without JavaScript, only the <noscript> message shows.
  el.dropzone.hidden = false;
  const settings = createSettingsView(root, actions);
  const lines = createFileLines(
    el.list,
    el.template,
    actions,
    el.detailsTemplate,
    () => el.input,
    (message) => {
      el.announce.textContent = message;
    },
  );

  const onInputChange = () => {
    const files = Array.from(el.input.files ?? []);
    el.input.value = ''; // allow choosing the same file again
    if (files.length > 0) actions.add(files);
  };
  const onClear = () => {
    actions.clear();
    // The button goes with the list; "Undo" is the next thing a keyboard user may want.
    el.undoButton.focus();
  };
  const onUndo = () => {
    actions.undoRemove();
    el.input.focus();
  };
  el.input.addEventListener('change', onInputChange);
  el.clear.addEventListener('click', onClear);
  el.undoButton.addEventListener('click', onUndo);
  // The whole page takes drops; while saving they're ignored rather than queued.
  const unbindDrop = bindDropzone(document.documentElement, {
    activeClass: 'is-dragging-files',
    onFiles: (files) => {
      if (!el.input.disabled) actions.add(files);
    },
  });

  return {
    render(state) {
      const merging = state.phase.kind === 'merging';
      const empty = state.items.length === 0;
      el.filesHead.hidden = empty;
      el.list.hidden = empty;
      el.dropzone.toggleAttribute('data-compact', !empty);
      lines.render(state.items, merging, state.output);
      const size = estimateText(estimateSize(state));
      el.summary.textContent = filesSummary(readyItems(state).length, totalPages(state), size);
      el.clear.disabled = merging;
      el.input.disabled = merging;
      const undo = undoText(state.removed);
      // Keep the offer in the page while "Undo" has focus, so focus has somewhere to stay.
      el.undo.hidden = undo === null;
      el.undoText.textContent = undo ?? '';
      el.undoButton.disabled = merging;
      settings.render(state);
    },
    showThumbnail: (id, bitmap) => lines.showThumbnail(id, bitmap),
    destroy() {
      el.input.removeEventListener('change', onInputChange);
      el.clear.removeEventListener('click', onClear);
      el.undoButton.removeEventListener('click', onUndo);
      unbindDrop();
      lines.destroy();
      settings.destroy();
    },
  };
}
