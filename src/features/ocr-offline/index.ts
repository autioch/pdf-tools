/**
 * "Text recognition offline" on the how-it-works page: which OCR languages are on this device, and
 * buttons that download one or all of them so scans can be read without internet.
 */
import { cloneTemplate, ref, slot } from '@lib/dom';
import {
  OCR_LANGUAGES,
  createTextRecognizer,
  keepLanguages,
  languageFor,
  languagesOnDevice,
  type OcrLanguage,
} from '@lib/ocr';
import { formatBytes } from '@shared';

const ALL = Object.keys(OCR_LANGUAGES) as OcrLanguage[];

/** Fill the list in `root` and wire its buttons. Refreshes each time the section opens. */
export function mountOcrOffline(root: HTMLDetailsElement): void {
  const list = ref(root, 'ocr-languages', HTMLElement);
  const template = ref(root, 'ocr-language', HTMLTemplateElement);
  const keepAll = ref(root, 'ocr-keep-all', HTMLButtonElement);
  const status = ref(root, 'ocr-status', HTMLElement);
  let busy = false;

  const render = async () => {
    const kept = await languagesOnDevice();
    list.replaceChildren(
      ...ALL.map((language) => {
        const { name, bytes } = OCR_LANGUAGES[language];
        const row = cloneTemplate(template, HTMLLIElement);
        const onDevice = kept.has(language);
        slot(row, 'name').textContent = name;
        slot(row, 'state').textContent = onDevice ? 'On this device' : formatBytes(bytes);
        const keep = ref(row, 'keep', HTMLButtonElement);
        keep.hidden = onDevice;
        keep.disabled = busy;
        keep.setAttribute('aria-label', `Keep ${name} for offline use`);
        keep.addEventListener('click', () => void download([language]));
        return row;
      }),
    );
    keepAll.hidden = kept.size === ALL.length;
    keepAll.disabled = busy;
  };

  const download = async (languages: readonly OcrLanguage[]) => {
    const kept = await languagesOnDevice();
    const missing = languages.filter((language) => !kept.has(language));
    busy = true;
    await render();
    try {
      await keepLanguages(createTextRecognizer(), missing, (language) => {
        status.textContent = `Downloading ${OCR_LANGUAGES[language].name}…`;
      });
      status.textContent =
        missing.length === 1
          ? `${OCR_LANGUAGES[missing[0] ?? 'eng'].name} is on this device now.`
          : 'Every language is on this device now.';
    } catch {
      status.textContent = 'Couldn’t download it. Check your internet connection and try again.';
    } finally {
      busy = false;
      await render();
    }
  };

  keepAll.addEventListener('click', () => void download(ALL));
  root.addEventListener('toggle', () => {
    if (root.open) void render();
  });
  void render();
}

/**
 * For the installed app: quietly download English and the browser's language, if they aren't
 * on this device yet, so reading scans works offline from the start.
 */
export async function keepInBackground(): Promise<void> {
  const kept = await languagesOnDevice();
  const wanted = [...new Set<OcrLanguage>(['eng', languageFor(navigator.language)])];
  const missing = wanted.filter((language) => !kept.has(language));
  if (missing.length) await keepLanguages(createTextRecognizer(), missing).catch(() => undefined);
}
