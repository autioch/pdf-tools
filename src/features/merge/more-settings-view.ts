/** The folded part of the result panel: its fields, and the summary shown while it's closed. */
import { ref } from '@lib/dom';
import { pageSizeHint, passwordHint } from './describe';
import type { MergeActions } from './engine';
import { SIDES, isMarginMode, marginHint } from './margins';
import { settingsSummary, type TypedMeta } from './settings-summary';
import {
  hasRestrictions,
  isPageNumberPosition,
  isPageSize,
  isWatermarkPosition,
  isWatermarkStrength,
  marginsProblem,
  readyItems,
  type MergeState,
} from './state';

export interface MoreSettingsView {
  render(state: MergeState): void;
  /** The title and author typed, for saving. */
  typed(): TypedMeta;
  destroy(): void;
}

type Actions = Pick<
  MergeActions,
  | 'setPageSize'
  | 'setPageNumbers'
  | 'setWatermark'
  | 'setMargins'
  | 'setFlatten'
  | 'setProtect'
  | 'setPassword'
  | 'setRemoveRestrictions'
>;

/** Set a field's value only when it differs: writing the same value back moves the caret. */
const sync = (input: HTMLInputElement, value: string) => {
  if (input.value !== value) input.value = value;
};

export function createMoreSettings(root: HTMLElement, actions: Actions): MoreSettingsView {
  const el = {
    more: ref(root, 'more', HTMLDetailsElement),
    summary: ref(root, 'more-summary', HTMLElement),
    filename: ref(root, 'filename', HTMLInputElement),
    pageSize: ref(root, 'page-size', HTMLSelectElement),
    pageSizeHint: ref(root, 'page-size-hint', HTMLElement),
    margins: ref(root, 'margins', HTMLElement),
    marginMode: ref(root, 'margin-mode', HTMLSelectElement),
    marginRow: ref(root, 'margin-row', HTMLElement),
    marginAllField: ref(root, 'margin-all-field', HTMLElement),
    marginAll: ref(root, 'margin-all', HTMLInputElement),
    marginEach: ref(root, 'margin-each', HTMLInputElement),
    marginSides: ref(root, 'margin-sides', HTMLElement),
    marginHint: ref(root, 'margin-hint', HTMLElement),
    numbers: ref(root, 'numbers', HTMLInputElement),
    numbersAt: ref(root, 'numbers-at', HTMLSelectElement),
    watermark: ref(root, 'watermark', HTMLInputElement),
    watermarkRow: ref(root, 'watermark-row', HTMLElement),
    watermarkText: ref(root, 'watermark-text', HTMLInputElement),
    watermarkPosition: ref(root, 'watermark-position', HTMLSelectElement),
    watermarkStrength: ref(root, 'watermark-strength', HTMLSelectElement),
    watermarkHint: ref(root, 'watermark-hint', HTMLElement),
    flatten: ref(root, 'flatten', HTMLInputElement),
    protect: ref(root, 'protect', HTMLInputElement),
    passwordRow: ref(root, 'password-row', HTMLElement),
    password: ref(root, 'password', HTMLInputElement),
    showPassword: ref(root, 'show-password', HTMLInputElement),
    passwordHint: ref(root, 'password-hint', HTMLElement),
    unrestrictRow: ref(root, 'unrestrict-row', HTMLElement),
    unrestrict: ref(root, 'unrestrict', HTMLInputElement),
    title: ref(root, 'title', HTMLInputElement),
    author: ref(root, 'author', HTMLInputElement),
  };
  const marginInputs = SIDES.map((side) => ref(root, `margin-${side}`, HTMLInputElement));
  const watermarkFields = [
    el.watermark,
    el.watermarkText,
    el.watermarkPosition,
    el.watermarkStrength,
  ] as const;
  const typed = (): TypedMeta => ({ title: el.title.value, author: el.author.value });

  /** The last state rendered, so typing a title or author can refresh the summary. */
  let last: MergeState | undefined;
  const showSummary = () => {
    if (last) el.summary.textContent = settingsSummary(last, typed());
  };
  let splitting = false;
  /** The title defaults to the file name without its extension; split parts get none. */
  const updateTitlePlaceholder = () => {
    const name = el.filename.value.trim() || el.filename.placeholder;
    el.title.placeholder = splitting ? '' : name.replace(/\.pdf$/i, '');
  };

  const onPageSize = () => {
    const size = el.pageSize.value;
    actions.setPageSize(isPageSize(size) ? size : null);
  };
  const onNumbers = () => {
    const at = el.numbersAt.value;
    actions.setPageNumbers(el.numbers.checked && isPageNumberPosition(at) ? at : null);
  };
  const onWatermark = () => {
    const position = el.watermarkPosition.value;
    const strength = el.watermarkStrength.value;
    actions.setWatermark({
      watermark: el.watermark.checked,
      watermarkText: el.watermarkText.value,
      ...(isWatermarkPosition(position) && { watermarkPosition: position }),
      ...(isWatermarkStrength(strength) && { watermarkStrength: strength }),
    });
  };
  const onWatermarkTick = () => {
    // The field shows up in the same render; the next thing to do is type the text.
    if (el.watermark.checked && el.watermarkText.value === '') el.watermarkText.focus();
  };
  const onMargins = () => {
    const mode = el.marginMode.value;
    actions.setMargins({
      mode: isMarginMode(mode) ? mode : null,
      all: el.marginAll.value,
      each: el.marginEach.checked,
      sides: Object.fromEntries(SIDES.map((side, i) => [side, marginInputs[i]?.value ?? ''])),
    });
  };
  const onFlatten = () => actions.setFlatten(el.flatten.checked);
  const onProtect = () => {
    actions.setProtect(el.protect.checked);
    // The field shows up in the same render; the next thing to do is type the password.
    if (el.protect.checked) el.password.focus();
  };
  const onPassword = () => actions.setPassword(el.password.value);
  const onShowPassword = () => {
    el.password.type = el.showPassword.checked ? 'text' : 'password';
  };
  const onUnrestrict = () => actions.setRemoveRestrictions(el.unrestrict.checked);

  const listeners: [EventTarget, string, () => void][] = [
    [el.pageSize, 'change', onPageSize],
    [el.numbers, 'change', onNumbers],
    [el.numbersAt, 'change', onNumbers],
    ...watermarkFields.map((field): [EventTarget, string, () => void] => [
      field,
      'change',
      onWatermark,
    ]),
    [el.watermarkText, 'input', onWatermark],
    [el.watermark, 'change', onWatermarkTick],
    [el.margins, 'input', onMargins],
    [el.flatten, 'change', onFlatten],
    [el.protect, 'change', onProtect],
    [el.password, 'input', onPassword],
    [el.showPassword, 'change', onShowPassword],
    [el.unrestrict, 'change', onUnrestrict],
    [el.title, 'input', showSummary],
    [el.author, 'input', showSummary],
    [el.filename, 'input', updateTitlePlaceholder],
  ];
  for (const [target, type, listener] of listeners) target.addEventListener(type, listener);

  const renderMargins = (state: MergeState, merging: boolean) => {
    const { margins } = state;
    el.marginMode.value = margins.mode ?? '';
    el.marginRow.hidden = margins.mode === null;
    el.marginSides.hidden = margins.mode === null || !margins.each;
    el.marginAllField.hidden = margins.each;
    el.marginEach.checked = margins.each;
    sync(el.marginAll, margins.all);
    marginInputs.forEach((input, i) => sync(input, margins.sides[SIDES[i] ?? 'top']));
    for (const field of [el.marginMode, el.marginAll, el.marginEach, ...marginInputs]) {
      field.disabled = merging;
    }
    const error = marginsProblem(state);
    el.marginHint.hidden = margins.mode === null;
    el.marginHint.textContent = error ?? (margins.mode ? marginHint(margins.mode) : '');
    el.marginHint.dataset['tone'] = error ? 'error' : 'info';
    for (const input of [el.marginAll, ...marginInputs]) {
      input.setAttribute('aria-invalid', String(error !== undefined));
    }
    // Saving waits for a valid width: show the field that needs it, even if the part was closed.
    if (error) el.more.open = true;
  };

  return {
    render(state) {
      splitting = state.output === 'split';
      last = state;
      const merging = state.phase.kind === 'merging';
      el.pageSize.value = state.pageSize ?? '';
      el.pageSize.disabled = merging;
      const sizeHint =
        state.pageSize === null
          ? pageSizeHint(readyItems(state).map((item) => item.info.pageSizes))
          : null;
      el.pageSizeHint.hidden = sizeHint === null;
      el.pageSizeHint.textContent = sizeHint ?? '';

      renderMargins(state, merging);

      el.numbers.checked = state.pageNumbers !== null;
      el.numbers.disabled = merging;
      el.numbersAt.hidden = state.pageNumbers === null;
      el.numbersAt.disabled = merging;
      if (state.pageNumbers) el.numbersAt.value = state.pageNumbers;

      el.watermark.checked = state.watermark;
      el.watermarkRow.hidden = !state.watermark;
      sync(el.watermarkText, state.watermarkText);
      el.watermarkPosition.value = state.watermarkPosition;
      el.watermarkStrength.value = state.watermarkStrength;
      for (const field of watermarkFields) field.disabled = merging;
      el.watermarkHint.hidden = !state.watermark;
      el.watermarkHint.textContent =
        state.watermarkText.trim() === ''
          ? 'Type the text to put on every page.'
          : 'It marks the pages but doesn’t protect them: a PDF editor can remove it.';

      el.flatten.checked = state.flatten;
      el.flatten.disabled = merging;

      el.protect.checked = state.protect;
      el.protect.disabled = merging;
      el.passwordRow.hidden = !state.protect;
      el.password.disabled = merging;
      el.showPassword.disabled = merging;
      sync(el.password, state.password);
      el.passwordHint.hidden = !state.protect;
      el.passwordHint.textContent = passwordHint(state.password, state.output === 'split');

      el.unrestrictRow.hidden = !hasRestrictions(state);
      el.unrestrict.checked = state.removeRestrictions;
      el.unrestrict.disabled = merging;

      el.title.disabled = merging;
      el.author.disabled = merging;
      updateTitlePlaceholder();
      showSummary();
    },
    typed,
    destroy() {
      for (const [target, type, listener] of listeners) target.removeEventListener(type, listener);
    },
  };
}
