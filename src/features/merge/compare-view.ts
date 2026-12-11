/** "Compare" in the file list and the status line. */
import { slot } from '@lib/dom';
import { describeComparison } from './compare';
import {
  comparePlan,
  currentComparisons,
  readyItems,
  type MergeItem,
  type MergeState,
} from './state';

/** Fill a row's two comparison cells, or hide them outside "Compare". */
export function syncCompareCells(row: HTMLElement, item: MergeItem, state: MergeState): void {
  const box = slot(row, 'compare');
  const plan = state.output === 'compare' ? comparePlan(state) : null;
  box.hidden = plan === null;
  if (!plan) return;
  const comparison = currentComparisons(state).get(item.id);
  let text = '—';
  let looks = '—';
  if (plan.first.id === item.id) text = 'The first file: the others are compared with it.';
  else if (comparison?.status === 'done') {
    text = describeComparison(comparison.differences, 'text');
    looks = describeComparison(comparison.differences, 'looks');
  } else if (comparison?.status === 'failed') text = 'Couldn’t compare this file.';
  else if (comparison !== undefined) text = looks = 'Comparing…';
  slot(row, 'compare-text').textContent = text;
  slot(row, 'compare-looks').textContent = looks;
}

const quoted = (names: readonly string[]) => names.map((name) => `“${name}”`).join(', ');

/** The status line in "Compare" while nothing is being saved. */
export function compareStatus(state: MergeState): string {
  const plan = comparePlan(state);
  const [only] = readyItems(state);
  if (!plan) return only ? `Add another file to compare with “${only.file.name}”.` : '';
  const first = plan.first.file.name;
  const comparisons = currentComparisons(state);
  const differ: string[] = [];
  for (const { item } of plan.pairs) {
    const comparison = comparisons.get(item.id);
    const name = item.file.name;
    if (comparison?.status === 'running') {
      return `Comparing “${name}” with “${first}”, page ${comparison.done + 1} of ${comparison.total}…`;
    }
    if (!comparison) return `Comparing with “${first}”…`;
    if (comparison.status === 'failed') {
      return `Couldn’t compare “${name}”. Remove it and add it again to retry.`;
    }
    if (comparison.differences.length) differ.push(name);
  }
  if (differ.length === 0) return `Every file matches “${first}”.`;
  const verb = differ.length === 1 ? 'differs' : 'differ';
  return `${quoted(differ)} ${verb} from “${first}”. Save the report to see where.`;
}
