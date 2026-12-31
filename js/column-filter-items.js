// The words and markup that show the column filters outside the table: the items under the filter bar (a computer), the items and the
// "add a column" list in the phone's Filters panel, and the stamp bar's parts. No state here: main.js passes in what to show.
//
// An entry is { key, text, isPaused, pausedTip }: the filter's words (column-filters.js columnFilterText), whether it is not applied
// because the season has no data for the column, and the sentence that says so.
import { escapeHtml } from './text.js?v=9dec79b977';

// One filter: its text opens the filter to edit it, the x removes it. A paused filter reads "· n/a" and says why when hovered.
function itemHtml(entry) {
  const words = entry.isPaused ? `${entry.text} · n/a` : entry.text;
  const tip = entry.isPaused ? ` title="${escapeHtml(entry.pausedTip)}"` : '';
  // The hover text is not heard by a screen reader or reached by keyboard, so a paused filter says "n/a" and why in its button's name.
  const editName = entry.isPaused ? `Edit the filter ${entry.text}, n/a. ${entry.pausedTip}` : `Edit the filter ${entry.text}`;
  return `<span class="cf-item${entry.isPaused ? ' is-paused' : ''}"${tip}>` +
    `<button type="button" class="cf-edit" data-cf-edit="${escapeHtml(entry.key)}" aria-label="${escapeHtml(editName)}">${escapeHtml(words)}</button>` +
    `<button type="button" class="cf-x" data-cf-remove="${escapeHtml(entry.key)}" aria-label="Remove the filter ${escapeHtml(entry.text)}">&times;</button></span>`;
}

export const itemsHtml = (entries) => entries.map(itemHtml).join('');

// The phone's "add" list: the stat columns the tab shows, the ones that already have a filter marked.
export function addOptionsHtml(columns, filteredKeys) {
  const option = ({ key, label }) => `<option value="${escapeHtml(key)}">${escapeHtml(label)}${filteredKeys.has(key) ? ' (set)' : ''}</option>`;
  return `<option value="">Add a column filter…</option>${columns.map(option).join('')}`;
}

// The stamp bar's part for one filter: the same words, "(n/a)" when it is paused.
export const stampPart = (entry) => (entry.isPaused ? `${entry.text} (n/a)` : entry.text);
