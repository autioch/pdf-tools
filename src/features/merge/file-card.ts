import { cloneTemplate, slot } from '@lib/dom';
import { formatBytes } from '@shared';
import type { FactKey, FileDetails } from './describe';

const FACT_KEYS: readonly FactKey[] = [
  'pages',
  'pageSize',
  'fileSize',
  'fileSaved',
  'title',
  'author',
  'madeWith',
  'version',
  'created',
  'modified',
  'interactive',
  'accessibility',
];

function renderNotices(card: HTMLElement, details: FileDetails): void {
  const list = slot(card, 'notices');
  const template = card.querySelector('template[data-slot="notice-template"]');
  list.replaceChildren();
  list.hidden = details.notices.length === 0;
  if (!(template instanceof HTMLTemplateElement)) return;
  for (const notice of details.notices) {
    const item = cloneTemplate(template, HTMLLIElement);
    item.dataset['tone'] = notice.tone;
    slot(item, 'notice-text').textContent = notice.text;
    list.append(item);
  }
}

function renderSize(card: HTMLElement, details: FileDetails): void {
  const bar = slot(card, 'size-bar');
  for (const part of details.sizeParts) {
    const segment = bar.querySelector<HTMLElement>(`[data-part="${part.key}"]`);
    // CSSOM writes are allowed by the CSP (unlike style="" attributes in markup).
    if (segment) segment.style.width = `${(part.share * 100).toFixed(2)}%`;
    const label = slot(card, `size-${part.key}`);
    label.textContent = formatBytes(part.bytes);
    label.parentElement?.toggleAttribute('data-empty', part.bytes === 0);
  }
}

/** Fill the details section of a file card, or hide it when there are no details yet. */
export function renderDetails(card: HTMLElement, details: FileDetails | null): void {
  const section = slot(card, 'details');
  section.hidden = details === null;
  if (!details) return;

  const excerpt = slot(card, 'excerpt');
  excerpt.hidden = details.excerpt === null;
  excerpt.textContent = details.excerpt ? `“${details.excerpt}”` : '';
  excerpt.title = details.excerpt ?? '';

  for (const key of FACT_KEYS) {
    const cell = slot(card, `fact-${key}`);
    const value = details.facts[key];
    cell.textContent = value ?? '—';
    cell.title = value ?? '';
    cell.toggleAttribute('data-unknown', value === null);
  }

  renderNotices(card, details);
  renderSize(card, details);
  const fonts = slot(card, 'fonts');
  fonts.hidden = details.fonts === null;
  slot(card, 'fonts-list').textContent = details.fonts ?? '';
}
