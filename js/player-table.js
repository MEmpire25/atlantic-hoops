// HTML of the player tile's season table: one row per season of the player, the Season column frozen at the left.
// Like table.js it keeps no state; everything comes in through `view`. Headers are built like the stats table's (table.js), so the
// sort button, the sort triangle and the "i" button look and behave the same way. The view also feeds measure.js, which fits the columns
// to the card, so it uses the stats table's names for the parts they share.
//
// view = {
//   columns:          manifest entries to show, Season first,
//   infoKeys:         Set of the keys of the context columns among them (Team, Pos, Age, GP, MP),
//   season:           the player's regular-season or playoffs block of the player file ({ seasons, cols, rank, pct, of }),
//   rows:             indexes into the block's seasons, in display order,
//   sort:             { key, direction } or null,
//   rankMode:         'rank' or 'percentile': which number sits beside each value,
//   rankDigits:       Map key -> digits of the widest number the column shows (see cardRankDigits),
//   inProgressSeason: label of the season still being played, or null,
//   windowSeasons:    Set of the season labels of a Best X window to mark, or null (the card was not opened from a Best X row),
//   bannerTitles:     Map key -> banner title (the card shows the ball-screen role banners; an empty map draws none),
//   glossary:         the glossary file (only its tooltips are used here, to decide where the "i" button goes)
// }
import { escapeHtml } from './text.js?v=8ede3f750a';
import { formatValue } from './format.js?v=8ede3f750a';
import { playerCellRanking } from './ranks.js?v=8ede3f750a';
import { BLANK_MARK, bannerGroups, bannerRowHtml, creditTagHtml, headerContentHtml, infoButtonHtml, placementClasses, rankChipHtml } from './table.js?v=8ede3f750a';
import { columnLabel } from './column-label.js?v=8ede3f750a';
import { IN_PROGRESS_LABEL } from './player-copy.js?v=8ede3f750a';

const SEASON_KEY = 'Season';

function headerCellHtml(column, view, groups) {
  const isSorted = view.sort?.key === column.key;
  const ariaSort = isSorted ? (view.sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
  const kindClass = column.key === SEASON_KEY ? 'season-col' : column.format === 'text' ? 'txt' : '';
  const classes = `${kindClass}${placementClasses(column, view, groups)}`.trim();
  const infoButton = view.glossary.entries[column.key]?.tooltip ? infoButtonHtml(column) : '';
  return `<th scope="col" class="${classes}" data-key="${escapeHtml(column.key)}" aria-sort="${ariaSort}">` +
    `<button type="button" class="sort" data-sort="${escapeHtml(column.key)}" aria-label="Sort by ${escapeHtml(columnLabel(column))}"></button>` +
    `${headerContentHtml(column.name, isSorted, infoButton)}${creditTagHtml(column, view)}</th>`;
}

// Digits of the widest rank (or percentile) a column shows, so its number slot lines up (the d1..d4 classes, see css).
export function cardRankDigits(columns, season, rows, rankMode) {
  const digits = new Map();
  for (const column of columns) {
    const numbers = rows.flatMap((row) => playerCellRanking(season, column.key, row, rankMode)?.number ?? []);
    if (numbers.length > 0) digits.set(column.key, String(Math.max(...numbers)).length);
  }
  return digits;
}

function seasonCellHtml(seasonLabel, view) {
  const live = seasonLabel === view.inProgressSeason ? `<span class="live-tag">${IN_PROGRESS_LABEL}</span>` : '';
  return `<th scope="row" class="season-col">${escapeHtml(seasonLabel)}${live}</th>`;
}

function cellHtml(row, column, view, placement) {
  const value = view.season.cols[column.key][row];
  const columnClass = `${placement}${view.sort?.key === column.key ? ' is-sorted' : ''}`;
  if (column.format === 'text') return `<td class="txt${columnClass}">${value === null ? '' : escapeHtml(value)}</td>`;
  if (value === null) return `<td class="num blank${columnClass}"><span class="value">${BLANK_MARK}</span></td>`;

  const ranking = playerCellRanking(view.season, column.key, row, view.rankMode);
  const valueHtml = `<span class="value">${formatValue(value, column)}</span>`;
  if (!ranking) return `<td class="num${columnClass}">${valueHtml}</td>`;
  return `<td class="num d${view.rankDigits.get(column.key)}${columnClass}">${valueHtml}${rankChipHtml(ranking.number, ranking.step, ranking.total, view.rankMode)}</td>`;
}

export function playerTableHtml(view) {
  const groups = bannerGroups(view);
  const colgroup = `<colgroup>${view.columns.map(() => '<col>').join('')}</colgroup>`;   // measure.js writes the widths
  const bannerRow = bannerRowHtml(view, groups, 'season-col');
  const headerRow = `<tr>${view.columns.map((column) => headerCellHtml(column, view, groups)).join('')}</tr>`;
  const otherColumns = view.columns.slice(1);   // the Season column is drawn by seasonCellHtml
  const placements = otherColumns.map((column) => placementClasses(column, view, groups));
  const bodyRows = view.rows.map((row) => {
    const seasonLabel = view.season.seasons[row];
    const rowClass = view.windowSeasons?.has(seasonLabel) ? ' class="in-window"' : '';
    return `<tr${rowClass}>${seasonCellHtml(seasonLabel, view)}${otherColumns.map((column, index) => cellHtml(row, column, view, placements[index])).join('')}</tr>`;
  }).join('');
  return `${colgroup}<thead>${bannerRow}${headerRow}</thead><tbody>${bodyRows}</tbody>`;
}
