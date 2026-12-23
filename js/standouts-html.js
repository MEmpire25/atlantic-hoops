// The markup of the Standouts view's parts. Pure text-building: no state, no measuring (standouts-view.js does those).
//
// A ranking is what ranks.js playerCellRanking returns in percentile mode: { percentile, total, step }. `block` is the player's regular-season
// or playoffs block and `row` the chosen season's position in it.
import { escapeHtml } from './text.js?v=f8d61f84e1';
import { formatValue } from './format.js?v=f8d61f84e1';
import { sourceTag } from './columns.js?v=f8d61f84e1';
import { infoButtonHtml } from './table.js?v=f8d61f84e1';
import { columnLabel } from './column-label.js?v=f8d61f84e1';
import { playerCellRanking } from './ranks.js?v=f8d61f84e1';
import { turnButtonHtml } from './fingerprint-button.js?v=f8d61f84e1';
import { IMPACT_LINES, NOTE, BEST_HEADING, WORST_HEADING, CHART_TITLE, tabLinkTitle } from './standouts-copy.js?v=f8d61f84e1';

// The tab's star: an outline, drawn in the current text colour.
export const STAR_SVG = '<svg class="so-star" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 1.6l1.93 3.98 4.37.6-3.18 3.05.78 4.35L8 11.5l-3.9 2.08.78-4.35L1.7 6.18l4.37-.6z"/></svg>';

// A small sample of the line the chart draws for this Impact Aggregate (Impact solid and strong, O-Impact solid, D-Impact dotted).
const swatchHtml = (lineIndex) => `<svg class="so-swatch" viewBox="0 0 22 8" aria-hidden="true"><line class="so-l so-l${lineIndex + 1}" x1="1" x2="21" y1="4" y2="4"/></svg>`;

const percentileRanking = (block, row, key) => playerCellRanking(block, key, row, 'percentile');

export function percentileChipHtml(ranking) {
  return `<span class="so-pct r${ranking.step}" title="Percentile ${ranking.percentile} (among ${ranking.total})">${ranking.percentile}</span>`;
}

// The bar runs from 0 to the percentile in the percentile's colour; the tick is the league middle.
function percentileBarHtml(ranking) {
  return `<span class="so-bar" aria-hidden="true"><i class="r${ranking.step}" style="width:${Math.max(ranking.percentile, 1.5)}%"></i><u></u></span>`;
}

// One line of Best or Worst: name, its tab as a link, value, bar, percentile. A credited stat carries the table's credit tag.
function statLineHtml(line, ranking) {
  const { column, tab } = line.stat;
  const credit = column.source ? `<span class="so-credit" title="Source: ${escapeHtml(column.source)}">${escapeHtml(sourceTag(column.source))}</span>` : '';
  const name = `<span class="so-name">${escapeHtml(columnLabel(column))}${infoButtonHtml(column)}${credit}</span>`;
  const tabLink = `<button type="button" class="so-tablink" data-so-tab="${escapeHtml(tab)}" data-so-key="${escapeHtml(column.key)}" title="${escapeHtml(tabLinkTitle(tab, columnLabel(column)))}">${escapeHtml(tab)}</button>`;
  return `<li class="so-line"><span class="so-label">${name}${tabLink}</span><span class="so-val">${escapeHtml(formatValue(line.value, column))}</span>` +
    `${percentileBarHtml(ranking)}${percentileChipHtml(ranking)}</li>`;
}

function listHtml(heading, lines, block, row) {
  const items = lines.map((line) => statLineHtml(line, percentileRanking(block, row, line.stat.column.key))).join('');
  return `<section class="so-list"><h3>${heading}</h3><ol>${items}</ol></section>`;
}

// Where the figures name a line: the column's full name, and the short one where the full one does not fit (the hover title keeps the full name).
const lineNameHtml = (column, line) => `<span class="so-cell-name" title="${escapeHtml(column.name)}"><span class="name-full">${escapeHtml(column.name)}</span><span class="name-short">${line.shortName}</span></span>`;

// The three Impact Aggregates of the chosen season as figures with their percentile, for the control row on a computer.
export function figuresHtml(columnsByKey, block, row) {
  const cells = IMPACT_LINES.map((line, lineIndex) => {
    const column = columnsByKey.get(line.key);
    return `<div class="so-figure-cell"><div class="so-figure-head">${swatchHtml(lineIndex)}${lineNameHtml(column, line)}${infoButtonHtml(column)}</div>` +
      `<div class="so-figure-value"><span class="so-fig">${escapeHtml(formatValue(block.cols[line.key][row], column))}</span>${percentileChipHtml(percentileRanking(block, row, line.key))}</div></div>`;
  });
  return `<div class="so-figures-row" role="group" aria-label="Impact Aggregates that season">${cells.join('')}</div>`;
}

// The same three on a phone: lines shaped like the list lines, under the chart.
function readoutLinesHtml(columnsByKey, block, row) {
  const lines = IMPACT_LINES.map((line, lineIndex) => {
    const column = columnsByKey.get(line.key);
    const ranking = percentileRanking(block, row, line.key);
    return `<li class="so-line"><span class="so-label">${swatchHtml(lineIndex)}<span class="so-name">${escapeHtml(column.name)}${infoButtonHtml(column)}</span></span>` +
      `<span class="so-val so-fig">${escapeHtml(formatValue(block.cols[line.key][row], column))}</span>${percentileBarHtml(ranking)}${percentileChipHtml(ranking)}</li>`;
  });
  return `<ol class="so-readout-lines" aria-label="Impact Aggregates that season">${lines.join('')}</ol>`;
}

// The view's body: the chart's place with the button that turns the card over under it, then the season's block (the figures on a phone,
// Best and Worst, the note).
export function viewHtml({ columnsByKey, block, row, lists, phone }) {
  return `<div class="so-career"><h3>${CHART_TITLE}</h3><div class="so-plot"></div>${turnButtonHtml()}</div>` +
    `<div class="so-season">${phone ? readoutLinesHtml(columnsByKey, block, row) : ''}` +
    `<div class="so-lists">${listHtml(BEST_HEADING, lists.best, block, row)}${listHtml(WORST_HEADING, lists.worst, block, row)}</div>` +
    `<p class="so-note">${NOTE}</p></div>`;
}

