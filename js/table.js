// Turns the prepared view of the table into HTML. No state of its own: everything it needs is passed in `view`.
//
// view = {
//   columns:      manifest entries to show, in order (Player first),
//   infoKeys:     Set of the keys of the context columns among them (Team, Pos, Age, GP, MP; Seasons in Multi),
//   season:       the loaded season file, or in Multi mode the aggregated one (see multi.js),
//   rows:         row indexes in display order,
//   rankTables:   Map key -> rank table (columns without one show no rank),
//   selected:     Map EntityId -> name of the players ticked for compare (their checkboxes are drawn checked),
//   rankMode:     'rank' or 'percentile': which number is shown beside each value,
//   rankDigits:   Map key -> digits of the widest number the column shows (the cell's d1..d4 class sizes its number slot),
//   averages:     Map key -> value of the Average row's cell, or null for a blank one (see average-row.js),
//   sort:         { key, direction },
//   bannerTitles: Map key -> banner title (groups of columns, e.g. "1-Year RAPM Measures"),
//   glossary:     the glossary file (only its tooltips are used here, to decide where the "i" button goes),
//   columnFilterTools: the header's second line with the funnels, or null/absent for none (see below)
// }
import { escapeHtml } from './text.js?v=ed8fd9ae50';
import { formatValue } from './format.js?v=ed8fd9ae50';
import { colorStep, shownNumber } from './ranks.js?v=ed8fd9ae50';
import { sourceTag } from './columns.js?v=ed8fd9ae50';
import { columnLabel } from './column-label.js?v=ed8fd9ae50';
import { AVERAGE_LABEL, AVERAGE_SCREEN_READER_NAME, AVERAGE_TIP } from './average-copy.js?v=ed8fd9ae50';

export const BLANK_MARK = '–';

// Text of one cell, or null for a blank. Text columns are shown as stored.
export function cellText(season, row, column) {
  const value = season.cols[column.key][row];
  if (value === null) return null;
  return column.format === 'text' ? value : formatValue(value, column);
}

// A header name may wrap after a space, a capital letter that follows two lowercase letters, "/" or ":"
// ("OnORtg" -> "On" "ORtg"). The pieces keep their spaces, so joining them gives back the name. The column fitter
// measures the same pieces, so it must split names exactly like the header does.
export function headerPieces(name) {
  return name.replace(/([a-z]{2})(?=[A-Z])|[/:]|\s/g, (breakPoint) => `${breakPoint}\u0000`).split('\u0000').filter((piece) => piece !== '');
}

// Source tag under a third-party column's header. When any shown column has one, the others get an empty tag line, so
// all names and tools lines in the row line up.
export function creditTagHtml(column, view) {
  if (column.source) {
    return `<span class="credit-tag" title="Source: ${escapeHtml(column.source)}">${escapeHtml(sourceTag(column.source))}</span>`;
  }
  return view.columns.some((shown) => shown.source) ? '<span class="credit-tag" aria-hidden="true">&nbsp;</span>' : '';
}

// The header's name as it is drawn, at most two lines. The pieces are joined by <wbr>, so the name may break there. The last piece, the
// sort triangle (sorted column only) and the "i" button are one group that never breaks: the triangle and the button therefore always
// sit beside the last line of the name, never above it and never on a line of their own. measure.js builds the same markup to measure it.
export function headerContentHtml(name, hasTriangle, infoButton) {
  const pieces = headerPieces(name);
  const last = pieces.pop();
  const beforeLast = pieces.map((piece) => `${escapeHtml(piece)}<wbr>`).join('');
  const triangle = hasTriangle ? '<i class="tri" aria-hidden="true"></i>' : '';
  return `<div class="th-in"><span class="nt">${beforeLast}<span class="lw">${escapeHtml(last)}${triangle}${infoButton}</span></span></div>`;
}

export function infoButtonHtml(column) {
  return `<button type="button" class="info" data-info="${escapeHtml(column.key)}" aria-label="About ${escapeHtml(columnLabel(column))}" aria-expanded="false">i</button>`;
}

// ---------- the header's second line (the stats table on a computer; `view.columnFilterTools`) ----------
// view.columnFilterTools = {
//   textByKey: Map key -> the words of the column's filter ("Rim FG% ≥ 65"), for the columns that have one,
//   atLimit:   true when the filter limit is reached: the funnels of unfiltered columns are then off,
// }
// It is null on a phone and for the player card's table, whose headers keep the "i" beside the name and have no funnels.
//
// A numeric stat column gets a second line holding its "i" and its funnel; the name line then holds the name alone. The other columns (Player,
// Team, Pos, GP, MP, Age, Seasons) keep their "i" beside the name and get an empty second line, so all names stay on one level.

// Stat columns only: not Player, not the context columns, and nothing that is text.
export function hasFunnel(column, view) {
  return Boolean(view.columnFilterTools) && column.key !== 'Player' && !view.infoKeys.has(column.key) && column.format !== 'text';
}

// The "i" of the second line: the button is a 24px target around the drawn circle (the .info-mark).
function infoToolHtml(column) {
  return `<button type="button" class="info tool" data-info="${escapeHtml(column.key)}" aria-label="About ${escapeHtml(columnLabel(column))}" aria-expanded="false"><span class="info-mark" aria-hidden="true">i</span></button>`;
}

const FUNNEL_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 3h12l-4.6 5.5V13.2l-2.8-1.6V8.5z"/></svg>';

// A funnel with a filter set is marked and opens that filter for editing. At the limit the funnels of the other columns are off: dimmed,
// not clickable (main.js ignores their clicks), and without a message.
function funnelToolHtml(column, tools) {
  const filterText = tools.textByKey.get(column.key);
  const isOff = !filterText && tools.atLimit;
  const label = filterText ? `Edit the filter ${filterText}` : `Filter ${columnLabel(column)}`;
  return `<button type="button" class="tool funnel${filterText ? ' is-set' : ''}${isOff ? ' is-off' : ''}" data-funnel="${escapeHtml(column.key)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" aria-haspopup="dialog"${isOff ? ' aria-disabled="true"' : ''}>${FUNNEL_ICON}</button>`;
}

function headerToolsHtml(column, view, hasTooltip) {
  if (!hasFunnel(column, view)) return '<div class="th-tools" aria-hidden="true"></div>';
  return `<div class="th-tools">${hasTooltip ? infoToolHtml(column) : ''}${funnelToolHtml(column, view.columnFilterTools)}</div>`;
}

// The groups of stat columns: `starts` holds the keys of the first stat column and of the first column under each banner (they get the
// wider left gutter). The frozen first column (Player here, Season in the player card) and the context columns (view.infoKeys) are not
// stat columns.
// `apart` is true when two or more different banners show. Then the groups must be told apart: a run of plain columns after a banner
// group (the screen assists after the ball handler's) starts a group of its own, and the cells of a group's first column take `apart`
// (a left gutter of at least --apart-gutter-min, see css) while each banner's rule stops short of its neighbour's. A table with one
// banner (Impact) is drawn as before.
export function bannerGroups(view) {
  const titleOf = (column) => view.bannerTitles.get(column.key) ?? null;
  const apart = new Set(view.columns.map(titleOf).filter((title) => title !== null)).size >= 2;
  const starts = new Set();
  let previousTitle = null;
  let seenStatColumn = false;
  for (const [index, column] of view.columns.entries()) {
    if (index === 0 || view.infoKeys.has(column.key)) continue;
    const title = titleOf(column);
    const startsAfterBanner = apart && title === null && previousTitle !== null;
    if (!seenStatColumn || (title !== null && title !== previousTitle) || startsAfterBanner) starts.add(column.key);
    seenStatColumn = true;
    previousTitle = title;
  }
  return { starts, apart };
}

// Classes every cell of a column shares, header and body: context columns are quieter, a group's first column has the wide gutter.
export function placementClasses(column, view, groups) {
  const gutter = groups.starts.has(column.key) ? (groups.apart ? ' gutter apart' : ' gutter') : '';
  return `${view.infoKeys.has(column.key) ? ' context' : ''}${gutter}`;
}

function headerCellHtml(column, view, groups) {
  const isSorted = view.sort.key === column.key;
  const ariaSort = isSorted ? (view.sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
  const hasTooltip = view.glossary.entries[column.key]?.tooltip;
  const infoButton = hasTooltip && !hasFunnel(column, view) ? infoButtonHtml(column) : '';   // with a funnel the "i" goes to the second line
  const toolsClass = view.columnFilterTools ? ' has-tools' : '';
  const classes = `${column.format === 'text' ? 'txt' : ''}${column.key === 'Player' ? ' player' : ''}${placementClasses(column, view, groups)}${toolsClass}`.trim();
  const secondLine = view.columnFilterTools ? headerToolsHtml(column, view, hasTooltip) : '';

  // The sort button covers the whole cell, so a click anywhere in the header sorts and the keyboard has one control to reach. The name
  // is drawn above it (see .th-in); the "i" button and the funnel are part of that drawing and take their clicks for themselves.
  return `<th scope="col" class="${classes}" data-key="${escapeHtml(column.key)}" aria-sort="${ariaSort}">` +
    `<button type="button" class="sort" data-sort="${escapeHtml(column.key)}" aria-label="Sort by ${escapeHtml(columnLabel(column))}"></button>` +
    `${headerContentHtml(column.name, isSorted, infoButton)}` +
    `${creditTagHtml(column, view)}${secondLine}</th>`;
}

// Banner row above runs of grouped columns, or '' when no shown column has a banner. The frozen first cell must stay a single cell, so a blank
// run that starts at the first column is split in two; `frozenClass` is that cell's class (Player here, Season in the player card).
export function bannerRowHtml(view, groups, frozenClass) {
  const titleOf = (column) => view.bannerTitles.get(column.key) ?? null;
  if (!view.columns.some((column) => titleOf(column))) return '';

  let cells = '';
  let start = 0;
  while (start < view.columns.length) {
    const title = titleOf(view.columns[start]);
    let end = start;
    while (end < view.columns.length && titleOf(view.columns[end]) === title) end++;
    const span = end - start;

    if (title) {
      const gutter = groups.starts.has(view.columns[start].key) ? (groups.apart ? ' gutter apart' : ' gutter') : '';
      cells += `<th scope="colgroup" class="group${gutter}" colspan="${span}">${escapeHtml(title)}</th>`;
    } else if (start === 0) {
      cells += `<th class="group-blank ${frozenClass}"></th>`;
      if (span > 1) cells += `<th class="group-blank" colspan="${span - 1}"></th>`;
    } else {
      cells += `<th class="group-blank" colspan="${span}"></th>`;
    }
    start = end;
  }
  return `<tr>${cells}</tr>`;
}

// The small colored number beside a value (a boxed chip in percentile mode, see css). `total` is how many players share the ranking.
export function rankChipHtml(number, step, total, mode) {
  const title = mode === 'percentile' ? `Percentile ${number} (among ${total})` : `Rank ${number} of ${total}`;
  return `<span class="rank r${step}" title="${title}">${number}</span>`;
}

function rankHtml(rankTable, value, mode) {
  return rankChipHtml(shownNumber(rankTable, value, mode), colorStep(rankTable, value, mode), rankTable.total, mode);
}

// The compare checkbox before a player's name. The label is the visible square and also carries the larger tap area.
function pickBoxHtml(row, name, view) {
  const entityId = view.season.id[row];
  const checked = view.selected.has(entityId) ? ' checked' : '';
  return `<label class="pick"><input type="checkbox" class="pick-input" data-id="${entityId}" aria-label="Select ${escapeHtml(name)} to compare"${checked}><span class="pick-box" aria-hidden="true"></span></label>`;
}

// The attributes that make a cell show a tooltip (hint.js reads them): the text, and optionally a title and a link with its own words.
function noteAttributesHtml(note) {
  if (!note) return '';
  return ` data-tip="${escapeHtml(note.text)}"` +
    (note.title ? ` data-tip-title="${escapeHtml(note.title)}"` : '') +
    (note.href ? ` data-tip-href="${escapeHtml(note.href)}" data-tip-link-text="${escapeHtml(note.linkText)}"` : '');
}

function cellHtml(row, column, view, placement) {
  const value = view.season.cols[column.key][row];
  const columnClass = `${placement}${view.sort.key === column.key ? ' is-sorted' : ''}`;

  if (column.key === 'Player') {
    // The name is a real link: a plain click opens the player tile (main.js), a middle click or copied link opens the same tile on a fresh page.
    const entityId = view.season.id[row];
    return `<th scope="row" class="player" title="${escapeHtml(value)}">${pickBoxHtml(row, value, view)}` +
      `<a class="player-link" href="?player=${entityId}" data-player="${entityId}">${escapeHtml(value)}</a></th>`;
  }
  // Multi and Best X: some cells carry a tooltip, and values built from fewer seasons than the player has are shown muted.
  const note = view.season.cellNote?.(column, row) ?? null;
  const noteAttribute = noteAttributesHtml(note);
  if (column.format === 'text') {
    return `<td class="txt${columnClass}"${noteAttribute}>${value === null ? '' : escapeHtml(value)}</td>`;
  }
  if (value === null) {
    return `<td class="num blank${columnClass}"><span class="value">${BLANK_MARK}</span></td>`;
  }
  const noteClasses = `${columnClass}${note?.fewer ? ' fewer' : ''}`;
  const rankTable = view.rankTables.get(column.key);
  if (!rankTable) return `<td class="num${noteClasses}"${noteAttribute}><span class="value">${formatValue(value, column)}</span></td>`;
  return `<td class="num d${view.rankDigits.get(column.key)}${noteClasses}"${noteAttribute}><span class="value">${formatValue(value, column)}</span>` +
    `${rankHtml(rankTable, value, view.rankMode)}</td>`;
}

// One cell of the Average row. It takes the column's own classes (digit slot, sorted wash, context) and, where the column shows a rank,
// an invisible copy of one, so the figure ends exactly where the column's figures end in Rank and in Percentile mode. A column
// with nothing to average stays empty.
function averageCellHtml(column, view, placement) {
  const average = view.averages.get(column.key);
  const sortedClass = view.sort.key === column.key ? ' is-sorted' : '';
  if (average === null) return `<td class="${column.format === 'text' ? 'txt' : 'num'}${placement}${sortedClass}"></td>`;
  const digits = view.rankDigits.get(column.key);
  const rankSlot = view.rankTables.has(column.key) ? `<span class="rank" aria-hidden="true">${'0'.repeat(digits)}</span>` : '';
  const slotClass = rankSlot ? ` d${digits}` : '';
  return `<td class="num${slotClass}${placement}${sortedClass}"><span class="value">${formatValue(average, column)}</span>${rankSlot}</td>`;
}

// The Average row closes the table (a <tfoot>: the rows that are sorted and counted are the <tbody>'s). Its first cell is named for a screen
// reader as the average, not as a player; it has no compare box and no link.
function averageRowHtml(view, placements) {
  const label = `<th scope="row" class="player avg-label" aria-label="${AVERAGE_SCREEN_READER_NAME}" data-tip="${escapeHtml(AVERAGE_TIP.text)}" data-tip-href="${AVERAGE_TIP.href}"><span class="avg-word">${AVERAGE_LABEL}</span></th>`;
  const cells = view.columns.slice(1).map((column, index) => averageCellHtml(column, view, placements[index + 1])).join('');
  return `<tfoot><tr>${label}${cells}</tr></tfoot>`;
}

export function tableHtml(view) {
  const groups = bannerGroups(view);
  const colgroup = `<colgroup>${view.columns.map(() => '<col>').join('')}</colgroup>`;
  const bannerRow = bannerRowHtml(view, groups, 'player');
  const headerRow = `<tr>${view.columns.map((column) => headerCellHtml(column, view, groups)).join('')}</tr>`;
  const placements = view.columns.map((column) => placementClasses(column, view, groups));
  const bodyRows = view.rows
    .map((row) => `<tr>${view.columns.map((column, index) => cellHtml(row, column, view, placements[index])).join('')}</tr>`)
    .join('');
  return `${colgroup}<thead>${bannerRow}${headerRow}</thead><tbody>${bodyRows}</tbody>${averageRowHtml(view, placements)}`;
}
