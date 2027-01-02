/** The result panel: file name, making it smaller, more settings, the save button, status and progress. */
import { ref } from '@lib/dom';
import type { PdfReport } from '@lib/pdf';
import type { MergeActions } from './engine';
import { shrinkAdvice } from './estimate';
import { createMoreSettings } from './more-settings-view';
import {
  canMerge,
  defaultName,
  estimateSize,
  isImageDpi,
  isImageFormat,
  isOutputMode,
  isShrinkLevel,
  savesPdf,
  outputExtension,
  type MergeState,
  type Phase,
} from './state';
import { saveLabel, statusText } from './status-text';

export interface SettingsView {
  render(state: MergeState): void;
  destroy(): void;
}

export function createSettingsView(
  root: HTMLElement,
  actions: Pick<
    MergeActions,
    | 'save'
    | 'cancel'
    | 'setShrink'
    | 'setKeepSharp'
    | 'setPageSize'
    | 'setPageNumbers'
    | 'setWatermark'
    | 'setMargins'
    | 'setFlatten'
    | 'setProtect'
    | 'setPassword'
    | 'setRemoveRestrictions'
    | 'setOutput'
    | 'setImageFormat'
    | 'setImageDpi'
  >,
): SettingsView {
  const el = {
    result: ref(root, 'result', HTMLElement),
    form: ref(root, 'form', HTMLFormElement),
    output: ref(root, 'output', HTMLFieldSetElement),
    imageOptions: ref(root, 'image-options', HTMLElement),
    imageFormat: ref(root, 'image-format', HTMLSelectElement),
    imageDpi: ref(root, 'image-dpi', HTMLSelectElement),
    pdfOptions: ref(root, 'pdf-options', HTMLElement),
    filename: ref(root, 'filename', HTMLInputElement),
    shrink: ref(root, 'shrink', HTMLInputElement),
    shrinkLevel: ref(root, 'shrink-level', HTMLSelectElement),
    keepSharpRow: ref(root, 'keep-sharp-row', HTMLElement),
    keepSharp: ref(root, 'keep-sharp', HTMLInputElement),
    shrinkAdvice: ref(root, 'shrink-advice', HTMLElement),
    save: ref(root, 'save', HTMLButtonElement),
    status: ref(root, 'status', HTMLElement),
    progressRow: ref(root, 'progress-row', HTMLElement),
    progress: ref(root, 'progress', HTMLProgressElement),
    cancel: ref(root, 'cancel', HTMLButtonElement),
    report: ref(root, 'report', HTMLElement),
    saveBar: ref(root, 'save-bar', HTMLElement),
    saveBarButton: ref(root, 'save-bar-button', HTMLButtonElement),
    saveBarProgress: ref(root, 'save-bar-progress', HTMLProgressElement),
    reportList: ref(root, 'report-list', HTMLElement),
  };
  // Hidden in the markup so that, without JavaScript, only the <noscript> message shows.
  el.result.hidden = false;
  const more = createMoreSettings(root, actions);

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const { title, author } = more.typed();
    actions.save(el.filename.value, title, author);
  };
  const onShrinkChange = () => {
    const level = el.shrinkLevel.value;
    actions.setShrink(el.shrink.checked && isShrinkLevel(level) ? level : null);
  };
  const onKeepSharpChange = () => actions.setKeepSharp(el.keepSharp.checked);
  const onOutputChange = (event: Event) => {
    const { value } = event.target as HTMLInputElement;
    if (isOutputMode(value)) actions.setOutput(value);
  };
  const onImageFormatChange = () => {
    const format = el.imageFormat.value;
    if (isImageFormat(format)) actions.setImageFormat(format);
  };
  const onImageDpiChange = () => {
    const dpi = Number(el.imageDpi.value);
    if (isImageDpi(dpi)) actions.setImageDpi(dpi);
  };
  const onCancel = () => actions.cancel();

  /** Whether the panel's own save button is on screen; the bar stands in while it isn't. */
  let saveInView = true;
  let hasFiles = false;
  const renderSaveBar = () => {
    const shown = hasFiles && !saveInView;
    el.saveBar.hidden = !shown;
    // Room at the foot of the page, so the bar never covers the last file or the footer.
    root.toggleAttribute('data-save-bar', shown);
  };
  const observer = new IntersectionObserver(([entry]) => {
    saveInView = entry?.isIntersecting ?? true;
    renderSaveBar();
  });
  observer.observe(el.save);
  el.form.addEventListener('submit', onSubmit);
  el.output.addEventListener('change', onOutputChange);
  el.imageFormat.addEventListener('change', onImageFormatChange);
  el.imageDpi.addEventListener('change', onImageDpiChange);
  el.shrink.addEventListener('change', onShrinkChange);
  el.shrinkLevel.addEventListener('change', onShrinkChange);
  el.keepSharp.addEventListener('change', onKeepSharpChange);
  el.cancel.addEventListener('click', onCancel);

  const renderProgress = (phase: Phase) => {
    const merging = phase.kind === 'merging';
    // The Cancel button goes away when the save ends; keep keyboard users in the panel.
    if (!merging && el.progressRow.contains(document.activeElement)) el.save.focus();
    el.progressRow.hidden = !merging;
    if (!merging) return;
    const { progress } = phase;
    // How long a download takes is unknown: a bar without a value moves to say it's working.
    if (progress?.stage === 'ocr-setup') el.progress.removeAttribute('value');
    // One step per file plus one for saving.
    else el.progress.value = progress ? progress.done / (progress.total + 1) : 0;
  };

  /** The report shown last, so a render without changes leaves the list alone. */
  let shownReport: PdfReport | undefined;
  const renderReport = (state: MergeState) => {
    const report = state.phase.kind === 'done' ? state.phase.report : undefined;
    el.report.hidden = !report;
    if (!report || report === shownReport) return;
    shownReport = report;
    void import('./report-view').then(({ showReport }) => showReport(el.reportList, report));
  };

  return {
    render(state) {
      const merging = state.phase.kind === 'merging';
      el.filename.placeholder = `${defaultName(state)}.${outputExtension(state)}`;
      el.filename.disabled = merging;
      for (const radio of el.output.querySelectorAll('input')) {
        radio.checked = radio.value === state.output;
      }
      el.output.disabled = merging;
      el.imageOptions.hidden = state.output !== 'images';
      el.imageFormat.value = state.imageFormat;
      el.imageFormat.disabled = merging;
      el.imageDpi.value = String(state.imageDpi);
      el.imageDpi.disabled = merging;
      el.pdfOptions.hidden = !savesPdf(state);
      el.shrink.checked = state.shrink !== null;
      el.shrink.disabled = merging;
      el.shrinkLevel.hidden = state.shrink === null;
      el.shrinkLevel.disabled = merging;
      if (state.shrink) el.shrinkLevel.value = state.shrink;
      el.keepSharpRow.hidden = state.shrink === null;
      el.keepSharp.checked = state.keepSharp;
      el.keepSharp.disabled = merging;
      const advice = shrinkAdvice(estimateSize(state));
      // The built page squeezes out the space between this and the sentence after it.
      el.shrinkAdvice.textContent = advice ? `${advice} ` : '';
      el.save.textContent = saveLabel(state);
      el.save.disabled = !canMerge(state);
      el.save.setAttribute('aria-busy', String(merging));
      el.status.textContent = statusText(state);
      el.status.dataset['tone'] = state.phase.kind === 'failed' ? 'error' : 'info';
      more.render(state);
      renderProgress(state.phase);
      hasFiles = state.items.length > 0;
      el.saveBarButton.textContent = el.save.textContent;
      el.saveBarButton.disabled = el.save.disabled;
      el.saveBarButton.setAttribute('aria-busy', String(merging));
      el.saveBarProgress.hidden = el.progressRow.hidden;
      if (el.progress.hasAttribute('value')) el.saveBarProgress.value = el.progress.value;
      else el.saveBarProgress.removeAttribute('value');
      renderSaveBar();
      renderReport(state);
    },
    destroy() {
      el.form.removeEventListener('submit', onSubmit);
      el.output.removeEventListener('change', onOutputChange);
      el.imageFormat.removeEventListener('change', onImageFormatChange);
      el.imageDpi.removeEventListener('change', onImageDpiChange);
      el.shrink.removeEventListener('change', onShrinkChange);
      el.shrinkLevel.removeEventListener('change', onShrinkChange);
      el.keepSharp.removeEventListener('change', onKeepSharpChange);
      el.cancel.removeEventListener('click', onCancel);
      observer.disconnect();
      more.destroy();
    },
  };
}
