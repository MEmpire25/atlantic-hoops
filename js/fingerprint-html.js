// The markup of the Fingerprint back. Pure text-building: no state, no measuring (fingerprint-fit.js and fingerprint-strips.js do those).
//
// The back has two kinds of markup. The frame (head, control row, body, stamp bar) is written once when the card is first turned over, and
// afterwards only filled in, so a control the visitor used is never replaced and keeps the keyboard focus. The print (the head row, one
// row per tab and the note) is written again whenever the season, the season type or the card's size changes.
import { escapeHtml } from './text.js?v=98a90cf207';
import { formatValue } from './format.js?v=98a90cf207';
import { sourceTag } from './columns.js?v=98a90cf207';
import { percentileChipHtml } from './standouts-html.js?v=98a90cf207';
import { tabLinkTitle } from './standouts-copy.js?v=98a90cf207';
import { frontButtonHtml } from './fingerprint-button.js?v=98a90cf207';
import { DECK, TAB_COLUMN_HEADING, WORST_HEADING, BEST_HEADING, PERCENTILE_LABEL, noteText, tabLabelTitle } from './fingerprint-copy.js?v=98a90cf207';

const AXIS_PERCENTILES = [0, 10, 50, 90, 100];

// The frame of the back. `toolsHtml` and `markHtml` are the front's own tools and AH, copied by fingerprint-back.js.
export function backFrameHtml(toolsHtml, markHtml) {
  return `<header class="tile-head fpb-head"><div class="tile-id"><div class="tile-kicker"></div><h2></h2><p class="tile-deck">${DECK}</p></div>${toolsHtml}${markHtml}</header>` +
    '<div class="fpb-controls">' +
      '<div class="seg" role="group" aria-label="Season type"><button type="button" data-tile-type="rs">Regular Season</button><button type="button" data-tile-type="po">Playoffs</button></div>' +
      '<label class="so-season-field"><span>Season</span><select data-card-season></select><span class="live-tag so-live" hidden>in progress</span></label>' +
      `${frontButtonHtml()}</div>` +
    '<div class="fpb-body"><div class="fp-host"></div></div>' +
    '<div class="stamp tile-stamp"><span><span class="stamp-name">Atlantic <i>Hoops</i></span> atlantichoops.app/?player=<span class="fpb-stamp-id"></span></span><span class="stamp-state fpb-stamp-state"></span></div>' +
    '<span class="sr-only fpb-tool-status" role="status"></span>';
}

// The table's credit tag for a stat from another source.
const creditHtml = (column) => (column.source ? `<span class="so-credit" title="Source: ${escapeHtml(column.source)}">${escapeHtml(sourceTag(column.source))}</span>` : '');

// A stat named at one end of its row: its name, value and percentile, as a link that turns the card face up and opens the stat's tab sorted
// by it. `data-fp-key` lets the strip ring the stat's dot while it is hovered.
function namedStatHtml(mark) {
  const { column, tab } = mark.stat;
  const credit = creditHtml(column);
  return `<button type="button" class="fp-lab" data-so-tab="${escapeHtml(tab)}" data-so-key="${escapeHtml(column.key)}" data-fp-key="${escapeHtml(column.key)}" title="${escapeHtml(tabLinkTitle(tab, column.name))}">` +
    `<span class="fp-lab-name">${escapeHtml(column.name)}</span>${credit}<span class="fp-lab-val">${escapeHtml(formatValue(mark.value, column))}</span>${percentileChipHtml(mark.ranking)}</button>`;
}

function tabRowHtml(tabRow, index) {
  const worstNearestFirst = [...tabRow.worst].reverse();   // Worst is listed worst first; the lowest stands nearest the strip, at the right
  return `<div class="fp-row"><button type="button" class="fp-tab" data-fp-tab="${escapeHtml(tabRow.tab)}" title="${escapeHtml(tabLabelTitle(tabRow.tab))}">${escapeHtml(tabRow.tab)}</button>` +
    `<div class="fp-side fp-w">${worstNearestFirst.map(namedStatHtml).join('')}</div>` +
    `<div class="fp-strip" data-strip="${index}"></div>` +
    `<div class="fp-side fp-b">${tabRow.best.map(namedStatHtml).join('')}</div></div>`;
}

// The print: the head row (the axis is placed exactly as the strips place their marks), one row per tab, and the note.
export function printHtml(rows, markCount) {
  const axis = AXIS_PERCENTILES.map((percentile) => `<span style="--p:${percentile}">${percentile}</span>`).join('');
  const note = noteText(markCount);
  return `<div class="fp"><div class="fp-row fp-headrow"><span class="fp-h fp-h-tab">${TAB_COLUMN_HEADING}</span><h3 class="fp-h fp-h-w">${WORST_HEADING}</h3>` +
    `<div class="fp-axis">${axis}<em title="${escapeHtml(note)}">${PERCENTILE_LABEL}</em></div><h3 class="fp-h fp-h-b">${BEST_HEADING}</h3></div>${rows.map(tabRowHtml).join('')}</div>` +
    `<p class="fp-note">${note}</p><div class="fp-flag" hidden></div>`;
}

// The flag over a strip that names the mark under the pointer: stat name (and credit tag), tab, value, percentile.
export function flagHtml(mark) {
  const { column, tab } = mark.stat;
  return `<b>${escapeHtml(column.name)}</b>${creditHtml(column)}<span class="fp-flag-tab">${escapeHtml(tab)}</span><span class="fp-flag-val">${escapeHtml(formatValue(mark.value, column))}</span>${percentileChipHtml(mark.ranking)}`;
}
