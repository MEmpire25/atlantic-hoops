// The margin note right of the stats table on a wide window: the sorted column's published glossary text and the rank key.
// All wording comes from glossary.json (through `entry`) and the column metadata; nothing here describes how a number is made.
import { COLOR_STEPS } from './ranks.js?v=e1869e96ca';
import { escapeHtml } from './text.js?v=e1869e96ca';
import { columnLabel } from './column-label.js?v=e1869e96ca';

function cssPixels(tokenName) {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(tokenName));
}

// The room the window leaves right of the table block beyond the note's own width, in pixels; the note fits when it is not negative.
// `block` is the table block; its parent is as wide as the window's content.
export function marginNoteSpareRoom(block) {
  return block.parentElement.clientWidth - block.offsetWidth - cssPixels('--margin-note-width');
}

// How far the note stands from the block: the usual distance (the gap to the table less the block's own right gutter), or less when
// the spare room is smaller, so the note never reaches past the window.
export function marginNoteOffset(spareRoom) {
  return Math.min(spareRoom, cssPixels('--margin-note-gap') - cssPixels('--gutter'));
}

// What the colored numbers mean, as a short list: the step's name (or, in percentile mode, its range) and its share of the rows.
// A dot of the swarm's color stands before each name, so the key is also the swarm's legend.
function rankKeyHtml(rankMode) {
  const steps = COLOR_STEPS.map((step, index) =>
    `<span><b class="r${index + 1}">${rankMode === 'percentile' ? step.percentiles : step.word}</b>${step.share}</span>`);
  return `<div class="mn-keys">${steps.join('')}</div>`;
}

// The three lines of the swarm's foot, each with a small picture of what it names. The box line is the player card's own key line.
const FOOT_ICONS = {
  box: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect class="bx-box" x="4" y="2" width="8" height="12"/><line class="bx-med" x1="4" x2="12" y1="8" y2="8"/></svg>',
  marker: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle class="sw-marker-ring" cx="8" cy="8" r="5"/><circle class="sw-marker-dot" cx="8" cy="8" r="3.4"/></svg>',
  ring: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle class="sw-dot hidden" cx="8" cy="8" r="3"/></svg>',
};

function swarmFootHtml({ hasBox, hasHiddenRows }) {
  const line = (icon, text) => `<span>${FOOT_ICONS[icon]}${text}</span>`;
  return '<div class="mn-foot">' +
    (hasBox ? line('box', 'Box: middle half of players, line = median') : '') +
    line('marker', 'The player under your pointer.') +
    (hasHiddenRows ? line('ring', 'Rings: players your filters hide.') : '') +
    '</div>';
}

// The swarm's section: its head line, the drawing and the foot. `swarm`: { headText, svgHtml, hasBox, hasHiddenRows }.
function swarmSectionHtml(swarm) {
  return `<div class="mn-swarm-head"><span class="mn-kicker">${escapeHtml(swarm.headText)}</span></div>` +
    swarm.svgHtml +
    swarmFootHtml(swarm);
}

// `column`: the sorted column's manifest entry. `entry`: its glossary.json entry. `link`: where "Glossary" leads.
// `rankHeading`: the key's title, for example "Rank, among rows shown" (the legend says the same).
// `swarm`: the swarm's section, or null for a column that has none (text columns).
export function marginNoteHtml({ column, entry, link, rankHeading, rankMode, swarm }) {
  // The head stays in view while the note scrolls, so the visitor always sees which column the swarm shows.
  return '<div class="mn-head"><div class="mn-kicker">Sorted by</div>' +
    `<h3>${escapeHtml(columnLabel(column))}</h3></div>` +
    `<p>${escapeHtml(entry.tooltip)}</p>` +
    (column.source ? `<p class="mn-small">Source: ${escapeHtml(column.source)}</p>` : '') +
    (entry.how_to_read ? `<div class="mn-kicker">How to read</div><p class="mn-small">${escapeHtml(entry.how_to_read)}</p>` : '') +
    `<a href="${link}">Glossary &rarr;</a>` +
    `<div class="mn-kicker">${escapeHtml(rankHeading)}</div>` +
    rankKeyHtml(rankMode) +
    (swarm ? swarmSectionHtml(swarm) : '');
}
