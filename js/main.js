// Stats page. The flow, top to bottom:
//   load data (data.js) -> apply filters (filters.js, then the column filters of column-filters.js) -> compute ranks (ranks.js) -> sort (sorting.js) -> render (table.js)
// This file holds the page state and connects the controls to that flow.
import { loadManifest, loadGlossary, loadSeason, loadSeasons, loadBoxes } from './data.js?v=ed8fd9ae50';
import { emptyFilters, activeFilterNames, chipLabel, filterRows } from './filters.js?v=ed8fd9ae50';
import { buildRankTable, buildRankTables, lookupRank, lookupPercentile, widestNumberDigits, colorStep, shownNumber, COLOR_STEPS } from './ranks.js?v=ed8fd9ae50';
import { formatValue } from './format.js?v=ed8fd9ae50';
import { naturalSortDirection, sortRows } from './sorting.js?v=ed8fd9ae50';
import {
  indexColumnsByKey, indexBannerTitles, findTab, defaultPicks, emptyColumnKeys, tabIsEmpty,
  newestSeasonWithData, splitPickedColumns,
} from './columns.js?v=ed8fd9ae50';
import { rowsOfSelected, namesNotInSeason } from './compare.js?v=ed8fd9ae50';
import { tableHtml } from './table.js?v=ed8fd9ae50';
import { addRoleLabels, columnLabel } from './column-label.js?v=ed8fd9ae50';
import { averageValues } from './average-row.js?v=ed8fd9ae50';
import { planColumns, applyColumns, forgetMeasurements } from './measure.js?v=ed8fd9ae50';
import { buildTabs, updateTabs, wireTabKeys } from './tabs.js?v=ed8fd9ae50';
import { markWhileHiddenOnRight } from './edge-fade.js?v=ed8fd9ae50';
import { markWhilePointerOver } from './scroll-hover.js?v=ed8fd9ae50';
import { pickerHtml, pickerLabel } from './picker.js?v=ed8fd9ae50';
import { loadingHtml, errorHtml, noResultsHtml, noMinSeasonsHtml, emptyTabHtml, busyHtml, busyErrorHtml } from './panels.js?v=ed8fd9ae50';
import { setUpTooltip } from './tooltip.js?v=ed8fd9ae50';
import { setUpHint } from './hint.js?v=ed8fd9ae50';
import { aggregateSeasons } from './multi.js?v=ed8fd9ae50';
import { MULTI_NOTE_HTML, SEASONS_KEY, SEASONS_COLUMN, SEASONS_ENTRY } from './multi-copy.js?v=ed8fd9ae50';
import { MIN_X, MAX_X, DEFAULT_X, findWindows, aggregateBestX } from './best-x.js?v=ed8fd9ae50';
import {
  SWITCH_TIP, PICKER_LABEL, FEWER_BUTTON_LABEL, MORE_BUTTON_LABEL, FLASH_TEXT, bestXNoteHtml, emptyStateHtml,
  BEST_X_SEASONS_COLUMN, BEST_X_SEASONS_ENTRY, BEST_X_PICKER_NOTE_HTML,
} from './best-x-copy.js?v=ed8fd9ae50';
import { checklistHtml, seasonButtonLabel, seasonButtonTip, seasonSpanLabel } from './season-list.js?v=ed8fd9ae50';
import { captionTitleHtml, bestXCaptionTitleHtml, deckHtml, seasonAndTypeText } from './caption.js?v=ed8fd9ae50';
import { stampText, fillStampState } from './stamp.js?v=ed8fd9ae50';
import {
  MAX_COLUMN_FILTERS, narrowByColumnFilters, withColumnFilter, columnFilterText,
} from './column-filters.js?v=ed8fd9ae50';
import { itemsHtml, addOptionsHtml, stampPart } from './column-filter-items.js?v=ed8fd9ae50';
import { setUpColumnFilterBox } from './column-filter-box.js?v=ed8fd9ae50';
import { escapeHtml, glossaryLink } from './text.js?v=ed8fd9ae50';
import { marginNoteSpareRoom, marginNoteOffset, marginNoteHtml } from './margin-note.js?v=ed8fd9ae50';
import { layoutSwarm } from './swarm-layout.js?v=ed8fd9ae50';
import { swarmHtml } from './swarm.js?v=ed8fd9ae50';
import { setUpSwarmNote } from './swarm-note.js?v=ed8fd9ae50';
import { setUpPlayerTile } from './player-tile.js?v=ed8fd9ae50';
import { setUpPlayerSearch } from './player-search.js?v=ed8fd9ae50';
import { setUpShortcuts } from './shortcuts.js?v=ed8fd9ae50';

const PHONE_QUERY = '(max-width: 640px)';   // keep in step with the @media rule at the end of css/site.css
const LOADING_DELAY_MS = 150;                // a cached or fast file never flashes the loading skeleton
const RESIZE_DELAY_MS = 120;
const RANK_MODE_KEY = 'ah-rank-mode';
const RANK_MODES = ['rank', 'percentile'];
const PLAYER_KEY = 'Player';                 // always shown, frozen, not in the picker
const POSITION_ORDER = ['PG', 'SG', 'SF', 'PF', 'C'];

// Which filter each input edits, and which input a removed chip hands focus back to.
const FILTER_OF_INPUT = {
  'f-q': 'search', 'f-pos': 'pos', 'f-team': 'team', 'f-min-seasons': 'minSeasons', 'f-mp': 'minMp', 'f-gp': 'minGp', 'f-age-min': 'ageMin', 'f-age-max': 'ageMax',
};
const INPUT_OF_CHIP = { search: 'f-q', pos: 'f-pos', team: 'f-team', minSeasons: 'f-min-seasons', minMp: 'f-mp', minGp: 'f-gp', age: 'f-age-min' };

const $ = (id) => document.getElementById(id);
const phone = window.matchMedia(PHONE_QUERY);

// ---------- state ----------
const state = {
  type: 'rs',
  season: null,            // the season of single mode
  multi: false,            // true: Multi mode, the table combines the ticked seasons
  ticked: [],              // Multi only: the seasons combined, newest first
  bestX: false,            // true: Best X mode, the table shows each player's best window of seasons (never on together with multi)
  bestXCount: DEFAULT_X,   // Best X only: how many seasons a window has
  tab: null,
  filters: emptyFilters(),
  sort: null,              // { key, direction }
  sortPicked: false,       // true once the visitor clicked a header; false while the tab's own rule chooses the sort
  picks: new Map(),        // tab name -> Set of picked column keys (created from the manifest defaults on first use)
  infoPicks: new Map(),    // tab name -> Set of shown Team, Pos, Age, GP, MP keys (all on at first use, like picks)
  filtersOpen: false,      // phone only
  rankMode: savedRankMode(),   // 'rank' | 'percentile': which number sits beside each value
  selected: new Map(),     // players ticked for compare: EntityId -> name; kept across tabs, seasons and RS/PO
  compare: false,          // true: the table shows only the selected players (see renderResults)
};
let manifest;
let glossary;
let columnsByKey;
let singleInfoColumns;     // the manifest's base columns after Player: the ones the visitor may hide
let bannerTitles;
let season = null;         // the data on screen: one season file, or in Multi and Best X the aggregated table; null while loading or after a load error
let status = 'loading';    // loading | ready | error (for the test hook)
let emptyKeys = new Set(); // columns with no data in the season(s) on screen
let shownRows = [];        // indexes passing the filter bar and the column filters, source order
let rankPoolRows = [];     // indexes the ranks, percentiles and the Average row are computed over (see rankPoolOf)
let view = null;           // what the table currently shows, null while a message panel is shown
let lastFit = null;        // what the width rule decided for it on a desktop window (null on a phone), for the test hook
let latestRequest = 0;
let seasonDraft = new Set();   // seasons ticked in the open checklist, not applied yet
let tooltip;
let hint;
let playerTile;
let columnFilterBox;
let boxOpenedFrom = null;  // 'header' (a funnel) or 'item' (a column filter's text): where the open column filter box hangs on a computer
let swarmNote;
let noteColumnKey = null;  // the column the margin note was last written for: a new column starts the note at its top
let noteColouredRows = new Set();   // the swarm's coloured dots: pool rows that also pass the column filters
const swarmCache = new WeakMap();   // season file -> { rows: its default view, layouts: swarm layouts by column and width }
const boxFiles = new Map();         // "rs/Score" -> the column's box file, null while asked for or when it could not be loaded

// ---------- small lookups ----------
const typeWord = () => (state.type === 'po' ? 'playoffs' : 'regular season');
// Multi and Best X both show one averaged row per player, over several seasons.
const aggregated = () => state.multi || state.bestX;
// The seasons the data on screen draws on: Best X looks at every season of the type, whichever window a player ends up with.
const activeSeasons = () => (state.multi ? state.ticked : state.bestX ? manifest.seasons[state.type] : [state.season]);
const seasonText = () => {
  if (state.multi) return `the selected seasons (${typeWord()})`;
  return state.bestX ? `Best ${state.bestXCount} seasons (${typeWord()})` : `${state.season} ${typeWord()}`;
};
// The lowest total minutes a shown row has (a player shown in Multi has at least that many in total). Multi: the lowest of the ticked
// seasons' floors. Best X: no season's floor says it, because each window is different, so it is the table's own lowest total.
const minMpFloor = () => {
  if (state.bestX) return season?.fewestMinutes ?? 0;
  return Math.min(...activeSeasons().map((label) => manifest.min_mp[state.type][label]));
};

// The tab as the visitor sees it: when seasons are combined, columns that cannot be averaged are left out (manifest `multi` rule "hidden").
function currentTab() {
  const tab = findTab(manifest, state.tab);
  if (!aggregated()) return tab;
  return { ...tab, columns: tab.columns.filter(({ key }) => columnsByKey.get(key).multi !== 'hidden') };
}

// Team, Pos, Age, GP and MP; when seasons are combined the Seasons column takes Team's place and the hidden ones (Team, Age) go.
function currentInfoColumns() {
  if (!aggregated()) return singleInfoColumns;
  return [columnsByKey.get(SEASONS_KEY), ...singleInfoColumns.filter((column) => column.multi !== 'hidden')];
}

// The visitor's last choice, kept like the theme. Storage can be blocked, then the default (rank) applies.
function savedRankMode() {
  try {
    const saved = localStorage.getItem(RANK_MODE_KEY);
    return RANK_MODES.includes(saved) ? saved : 'rank';
  } catch (error) {
    return 'rank';
  }
}

function rememberRankMode(mode) {
  try { localStorage.setItem(RANK_MODE_KEY, mode); } catch (error) { /* the choice just will not persist */ }
}

function picksOf(tab) {
  if (!state.picks.has(tab.name)) state.picks.set(tab.name, defaultPicks(findTab(manifest, tab.name)));   // the full tab, so Multi's hidden columns keep their default for single mode
  return state.picks.get(tab.name);
}

// Includes Seasons even in single mode, so a tab opened there still shows Seasons by default once Multi is switched on.
function allInfoPicks() {
  return new Set([...singleInfoColumns.map((column) => column.key), SEASONS_KEY]);
}

function infoPicksOf(tab) {
  if (!state.infoPicks.has(tab.name)) state.infoPicks.set(tab.name, allInfoPicks());
  return state.infoPicks.get(tab.name);
}

// ---------- loading the season(s) ----------
// Single mode: the season file itself. Multi: the ticked files, combined into one table (multi.js). Best X: every file of the type,
// each player's best window combined into one table (best-x.js).
async function loadSelection() {
  if (state.multi) return aggregateSeasons(manifest, state.type, await loadLabeled(state.type, state.ticked));
  if (state.bestX) return loadBestX();
  return loadSeason(state.type, state.season);
}

// The Best X table, with each player's window ({ type, x, seasons, skipped }, as the player card marks it) kept beside it: the window
// belongs to the table it was found for, so a row's link always opens the card with the window of the row it was clicked in.
async function loadBestX() {
  const loaded = await loadLabeled(state.type, manifest.seasons[state.type]);
  const table = aggregateBestX(manifest, state.type, state.bestXCount, loaded);
  table.windowsByPlayer = new Map(findWindows(manifest, state.type, state.bestXCount, loaded).map(({ entityId, seasons, skipped }) =>
    [entityId, { type: state.type, x: state.bestXCount, seasons: seasons.map((entry) => entry.label), skipped }]));
  return table;
}

// The season files of `labels`, each with its label: [{label, file}].
async function loadLabeled(seasonType, labels) {
  const files = await loadSeasons(seasonType, labels);
  return labels.map((label, index) => ({ label, file: files[index] }));
}

// What the load error panel names as the thing that could not be loaded.
function failedFileName() {
  if (state.multi) return 'the selected seasons';
  return state.bestX ? 'the season files' : `${state.type}/${state.season}.json`;
}

// Shows whatever `state` now asks for. A single season replaces the table with a loading skeleton; Multi and Best X keep the old
// table, dimmed, so the page does not jump while up to 27 files arrive.
async function showSelection() {
  const request = ++latestRequest;
  const keepOldTable = aggregated() && view !== null;
  season = null;
  syncSeasonControls();

  const loadingTimer = setTimeout(() => {
    status = 'loading';
    renderCaption();
    renderStamp();
    if (keepOldTable) showBusy(busyHtml(activeSeasons().length), false); else showPanel(loadingHtml());
  }, LOADING_DELAY_MS);
  try {
    const loaded = await loadSelection();
    if (request !== latestRequest) return;
    season = loaded;
    status = 'ready';
    applySeason();
  } catch (error) {
    if (request !== latestRequest) return;
    status = 'error';
    renderCaption();
    renderStamp();
    if (keepOldTable) showBusy(busyErrorHtml(), true); else showPanel(errorHtml(failedFileName()));
  } finally {
    clearTimeout(loadingTimer);
  }
}

// Everything that depends on which season data is on screen.
function applySeason() {
  hideBusy();
  emptyKeys = emptyColumnKeys(manifest, state.type, activeSeasons());
  fillFilterOptions();
  dropFiltersThatNoLongerApply();
  resetTableScroll();
  updateTabs($('tabs'), $('tab-select'), manifest.tabs, state.tab, emptyKeys);
  renderPicker();
  renderResults();
}

function fillFilterOptions() {
  const option = (value) => `<option>${escapeHtml(value)}</option>`;
  const positions = [...new Set(season.cols.Pos.filter((pos) => pos !== null))].sort((a, b) => {
    const rankA = POSITION_ORDER.indexOf(a) < 0 ? POSITION_ORDER.length : POSITION_ORDER.indexOf(a);
    const rankB = POSITION_ORDER.indexOf(b) < 0 ? POSITION_ORDER.length : POSITION_ORDER.indexOf(b);
    return rankA - rankB || a.localeCompare(b);
  });
  $('f-pos').innerHTML = `<option value="">All</option>${positions.map(option).join('')}`;
  if (state.multi) {
    $('f-min-seasons').innerHTML = state.ticked.map((unused, index) => `<option value="${index + 1}">${index + 1}+</option>`).join('');
  } else if (!state.bestX) {
    const teams = [...new Set(season.cols.Team)].sort();
    $('f-team').innerHTML = `<option value="">All</option>${teams.map(option).join('')}`;
  }
  $('f-mp').min = minMpFloor();
}

// A filter value chosen for another season may not exist here (a team that did not exist yet) or may now sit at or
// below this season's minutes floor.
function dropFiltersThatNoLongerApply() {
  const filters = state.filters;
  if (filters.team && !season.cols.Team.includes(filters.team)) filters.team = '';
  if (filters.pos && !season.cols.Pos.includes(filters.pos)) filters.pos = '';
  if (filters.minMp !== null && filters.minMp <= minMpFloor()) filters.minMp = null;
  if (state.multi) filters.minSeasons = Math.min(filters.minSeasons, state.ticked.length);   // the dropdown only goes up to the number of ticked seasons
}

function resetTableScroll() {
  $('table-wrap').scrollLeft = 0;
  $('table-wrap').scrollTop = 0;
}

// ---------- rendering ----------
// Everything that changes when a filter, the season or the picked columns change.
function renderResults() {
  if (!season) return;   // a control was used before the first season file arrived
  const selectedRows = rowsOfSelected(season, state.selected);
  ({ shown: shownRows, pool: rankPoolRows } = rowsToShow(state.filters, selectedRows));
  renderFilterState();
  renderCompareControls();
  renderSelectionNote(selectedRows.size - shownRows.length);
  renderLegend();
  renderNotice();
  renderMain();
  renderCaption();   // after renderMain: the deck names the sorted column only when a table is on screen
  renderStamp();
  columnFilterBox.refresh();   // the header it hangs from was drawn again, and the filters behind its count line may have changed
}

// The rows the table shows (those that pass the filter bar and the column filters; in the compare view only the ticked players among
// them) and the rank pool they are read against. `filters` is a whole set of filters (the page's own, or one with something changed,
// for the filter box's count line).
function rowsToShow(filters, selectedRows) {
  const { rows, pool } = rowsPassingFilters(filters);
  return { shown: state.compare ? rows.filter((row) => selectedRows.has(row)) : rows, pool };
}

// Column filters only hide rows: the pool the ranks, percentiles, Average row and every percentile filter are counted over is fixed
// by the filter bar (or the default view, see ranksOverDefaultView) before any column filter is looked at. So a number on screen
// means the same whatever column filters are set, and the next percentile filter uses the scale the chips show.
function rowsPassingFilters(filters) {
  const barRows = filterRows(season, filters);
  const pool = rankPoolOf(filters, barRows);
  return { rows: narrowByAppliedColumnFilters(filters, barRows, pool), pool };
}

// A paused filter (its column has no data here) is left out, as if it were not set.
function narrowByAppliedColumnFilters(filters, rows, pool) {
  const applied = filters.columnFilters.filter((filter) => !isPaused(filter));
  return applied.length === 0 ? rows : narrowByColumnFilters(season, rows, applied, pool, columnsByKey);
}

// While a name is searched or the compare view is on, ranks are computed over the default view: no filters, so the
// season file's own minutes floor and every position, team and age. A searched or compared player keeps their real
// league rank instead of "1 of 1", whatever other filters are set. Otherwise the pool is the rows the filter bar leaves.
const ranksOverDefaultView = (filters) => state.compare || filters.search.trim() !== '';

const rankPoolOf = (filters, barRows) => (ranksOverDefaultView(filters) ? defaultViewOf(season).rows : barRows);

// The controls that follow the mode and the season choice: type buttons, the two mode switches, season select, checklist button or
// Best X picker, the filters that exist in one mode only, and the note line of Multi or Best X.
function syncSeasonControls() {
  const available = manifest.seasons[state.type];
  $('type-rs').setAttribute('aria-pressed', String(state.type === 'rs'));
  $('type-po').setAttribute('aria-pressed', String(state.type === 'po'));
  $('multi-switch').setAttribute('aria-checked', String(state.multi));
  $('best-x-switch').setAttribute('aria-checked', String(state.bestX));
  $('season').innerHTML = available.map((label) => `<option>${escapeHtml(label)}</option>`).join('');
  $('season').value = state.season;
  $('season').hidden = state.multi;
  $('season-multi').hidden = !state.multi;
  $('season-field').hidden = state.bestX;   // the Best X picker takes the Season field's place
  $('best-x-field').hidden = !state.bestX;
  if (state.multi) {
    $('season-btn').textContent = seasonButtonLabel(available, state.ticked);
    const listTip = seasonButtonTip(available, state.ticked);
    if (listTip) $('season-btn').dataset.tip = listTip; else delete $('season-btn').dataset.tip;
  }
  syncBestXPicker();
  for (const field of document.querySelectorAll('[data-single-only]')) field.hidden = aggregated();
  for (const field of document.querySelectorAll('[data-multi-only]')) field.hidden = !state.multi;
  $('mp-label').textContent = aggregated() ? 'Min MP (total)' : 'Min MP';
  $('gp-label').textContent = state.bestX ? 'Min GP (total)' : 'Min GP';
  $('multi-note').innerHTML = state.bestX ? bestXNoteHtml(state.bestXCount) : MULTI_NOTE_HTML;
  $('multi-note').hidden = !aggregated();
  // The Seasons column means something else in each mode, so its column and glossary entries are swapped here.
  columnsByKey.set(SEASONS_KEY, state.bestX ? BEST_X_SEASONS_COLUMN : SEASONS_COLUMN);
  glossary.entries[SEASONS_KEY] = state.bestX ? BEST_X_SEASONS_ENTRY : SEASONS_ENTRY;
}

function syncBestXPicker() {
  $('best-x-value').textContent = state.bestXCount;
  $('best-x-fewer').disabled = state.bestXCount <= MIN_X;
  $('best-x-more').disabled = state.bestXCount >= MAX_X;
}

// Input values are only rewritten when `force` is set or the input is not being typed in.
function setInputValue(id, value, force) {
  const input = $(id);
  if ((force || document.activeElement !== input) && String(input.value) !== String(value)) input.value = value;
}

function syncFilterInputs(force) {
  const filters = state.filters;
  setInputValue('f-q', filters.search, force);
  setInputValue('f-pos', filters.pos, force);
  setInputValue('f-team', filters.team, force);
  setInputValue('f-min-seasons', filters.minSeasons, force);
  setInputValue('f-mp', filters.minMp ?? minMpFloor(), force);
  setInputValue('f-gp', filters.minGp ?? '', force);
  setInputValue('f-age-min', filters.ageMin ?? '', force);
  setInputValue('f-age-max', filters.ageMax ?? '', force);
}

function renderFilterState() {
  const names = activeFilterNames(state.filters);
  syncFilterInputs(false);
  for (const field of document.querySelectorAll('[data-filter]')) {
    field.classList.toggle('is-set', names.includes(field.dataset.filter));
  }
  const chip = (name, label, removeText) =>
    `<button type="button" class="chip" data-clear="${name}">${escapeHtml(label)}<span class="chip-x" aria-hidden="true">&times;</span><span class="sr-only"> (${removeText})</span></button>`;
  const compareChip = state.compare ? [chip('compare', `Comparing ${state.selected.size} players`, 'leave compare view')] : [];
  $('chips').innerHTML = [...compareChip, ...names.map((name) => chip(name, chipLabel(name, state.filters), 'remove filter'))].join('');

  // The Filters button counts the column filters too: they are set in the same panel on a phone.
  const setCount = names.length + state.filters.columnFilters.length;
  const filtersButton = $('filters-btn');
  filtersButton.textContent = `Filters${setCount ? ` (${setCount})` : ''}`;
  filtersButton.classList.toggle('is-set', setCount > 0);

  // Reset always keeps its place in the bar, so the fields never move when it appears.
  $('reset').classList.toggle('is-idle', setCount === 0 && !state.compare);
  renderColumnFilterItems();
}

// ---------- column filters ----------
// A filter whose column has no data in the season on screen is paused: it stays set and is shown as n/a, but it does not narrow the table.
// In Multi and Best X a column that cannot be averaged is not in the table at all, which comes to the same.
function isPaused(filter) {
  return Boolean(season) && (emptyKeys.has(filter.key) || !season.cols[filter.key]);
}

const columnFilterOf = (key) => state.filters.columnFilters.find((filter) => filter.key === key);
const atColumnFilterLimit = () => state.filters.columnFilters.length >= MAX_COLUMN_FILTERS;

// Every set filter in words, for the items, the stamp bar and the header's funnels.
function columnFilterEntries() {
  return state.filters.columnFilters.map((filter) => {
    const label = columnLabel(columnsByKey.get(filter.key));
    return {
      key: filter.key,
      text: columnFilterText(filter, label),
      isPaused: isPaused(filter),
      pausedTip: `No data for ${label} in ${seasonText()}, so this filter is not applied (n/a). It applies again in a season that has it.`,
    };
  });
}

// The stat columns the tab shows now: the ones a funnel can be on, and the phone's list offers.
function shownStatColumns() {
  const tab = currentTab();
  return splitPickedColumns(tab, picksOf(tab), emptyKeys).shownKeys
    .map((key) => columnsByKey.get(key))
    .filter((column) => column.format !== 'text')
    .map((column) => ({ key: column.key, label: columnLabel(column) }));
}

function renderColumnFilterItems() {
  const entries = columnFilterEntries();
  const html = itemsHtml(entries);
  $('cf-row').innerHTML = html;
  $('cf-closed').innerHTML = html;
  $('cf-section-items').innerHTML = html;
  $('cf-section-count').textContent = `${entries.length} of ${MAX_COLUMN_FILTERS}`;
  $('cf-add').innerHTML = addOptionsHtml(shownStatColumns(), new Set(entries.map((entry) => entry.key)));
  $('cf-add').disabled = atColumnFilterLimit();
}

// What the filter box needs to know about a column.
function describeFilterColumn(key) {
  const column = columnsByKey.get(key);
  return {
    label: columnLabel(column),
    unit: column.format.startsWith('pct') ? '%' : '',
    hasPercentile: column.rank !== 'none',   // a column the table does not rank has no better or worse, so no percentile
    lowerIsBetter: column.rank === 'lower',
  };
}

// How many players the table would show if `filter` were set (replacing the column's own): the box's count line.
function countWith(filter) {
  const selectedRows = rowsOfSelected(season, state.selected);
  const filters = { ...state.filters, columnFilters: withColumnFilter(state.filters.columnFilters, filter) };
  return { shown: rowsToShow(filters, selectedRows).shown.length, of: state.compare ? selectedRows.size : season.n };
}

// Where a computer's box hangs: under the header cell of its funnel, or under the filter's item in the bar.
function findBoxAnchor({ key }) {
  if (boxOpenedFrom === 'item') return $('cf-row').querySelector(`[data-cf-edit="${CSS.escape(key)}"]`)?.closest('.cf-item') ?? null;
  return $('grid').querySelector(`[data-funnel="${CSS.escape(key)}"]`)?.closest('th') ?? null;
}

// The control a column's box belongs to, now that the table or the items were drawn again: the column's funnel, or on a phone its list.
function controlOfColumnFilter(key) {
  const candidates = [$('grid').querySelector(`[data-funnel="${CSS.escape(key)}"]`), $('cf-add'), $('filters-btn')];
  return candidates.find((element) => element && element.offsetParent !== null && !element.disabled);
}

// A funnel, an item's text or the phone's list asks for a column's box. A funnel that is on again closes it. `typed` is what was typed
// in the box before the layout changed (see below).
function openColumnFilterBox(key, trigger, openedFrom, typed = null) {
  if (!columnFilterOf(key) && atColumnFilterLimit()) return;
  if (!phone.matches && columnFilterBox.openKey() === key && boxOpenedFrom === openedFrom) {
    columnFilterBox.close(true);
    return;
  }
  boxOpenedFrom = openedFrom;
  if (phone.matches) setFiltersOpen(true);   // the box lives in the panel
  columnFilterBox.open(key, columnFilterOf(key) ?? null, trigger, typed);
}

// The window crossed the phone's width: the headers and the box are laid out differently. An open box is drawn again in its new place
// with what was typed in it, and the funnel or list it belongs to is used as before.
function redrawForPhoneChange() {
  const openKey = columnFilterBox.openKey();
  const typed = columnFilterBox.typedDraft();
  columnFilterBox.close(false);
  renderResults();
  if (openKey) openColumnFilterBox(openKey, controlOfColumnFilter(openKey), phone.matches ? 'item' : 'header', typed);
}

function applyColumnFilter(filter) {
  state.filters.columnFilters = withColumnFilter(state.filters.columnFilters, filter);
  renderResults();
  controlOfColumnFilter(filter.key)?.focus({ preventScroll: true });
}

function removeColumnFilter(key) {
  state.filters.columnFilters = state.filters.columnFilters.filter((filter) => filter.key !== key);
  if (columnFilterBox.openKey() === key) columnFilterBox.close(false);
  renderResults();
  controlOfColumnFilter(key)?.focus({ preventScroll: true });
}

// ---------- the caption: heading and deck ----------
// What the season is called in the caption, deck and stamp: one season, Multi's span, or "Best 5 seasons".
function seasonLabelOnScreen() {
  if (state.multi) return seasonSpanLabel(manifest.seasons[state.type], state.ticked);
  return state.bestX ? `Best ${state.bestXCount} seasons` : state.season;
}

function renderCaption() {
  const typeName = state.type === 'po' ? 'Playoffs' : 'Regular Season';
  const seasonLabel = seasonLabelOnScreen();
  $('caption-title').innerHTML = state.bestX ? bestXCaptionTitleHtml(state.tab, state.bestXCount, typeName) : captionTitleHtml(state.tab, seasonLabel, typeName);

  let phase = 'players';
  if (status !== 'ready') phase = status;
  else if (tabIsEmpty(currentTab(), emptyKeys)) phase = 'empty-tab';
  $('deck').innerHTML = deckHtml({
    phase,
    lead: seasonAndTypeText(seasonLabel, typeName),
    season: state.season,
    multi: aggregated(),
    windowSize: state.bestX ? state.bestXCount : null,
    seasonCount: activeSeasons().length,
    shown: shownRows.length,
    poolSize: season?.n,
    floor: minMpFloor(),
    filters: state.filters,
    compare: state.compare,
    sortName: view ? columnLabel(columnsByKey.get(state.sort.key)) : null,
  });
}

// The stamp bar under the table. It follows the state, so it also changes while a season loads or fails to load.
function renderStamp() {
  fillStampState($('stamp-state'), stampText({
    tabName: state.tab,
    seasonLabel: seasonLabelOnScreen(),
    typeName: state.type === 'po' ? 'Playoffs' : 'Regular Season',
    multi: aggregated(),
    windowSize: state.bestX ? state.bestXCount : null,
    seasonCount: activeSeasons().length,
    percentile: state.rankMode === 'percentile',
    filters: state.filters,
    compare: state.compare,
    comparedCount: status === 'ready' ? shownRows.length : null,
    columnFilterParts: columnFilterEntries().map(stampPart),
    dataDate: manifest.data_date ?? manifest.exported_at,   // a manifest cached from before the data date existed has only the export time
  }));
}

// The Compare button: needs two ticked players to start, and always works as "Show all" while the compare view is on.
function renderCompareControls() {
  const button = $('compare-btn');
  button.textContent = state.compare ? 'Show all' : `Compare (${state.selected.size})`;
  button.disabled = !state.compare && state.selected.size < 2;
  button.classList.toggle('is-on', state.compare);
  button.title = state.compare ? 'Back to the full table (your ticks are kept)' : 'Tick at least 2 players to compare';
}

// Says how many selected players the filters hide (compare view only) and who has no row in this season.
function renderSelectionNote(hiddenByFilters) {
  const sentences = [];
  if (state.compare && hiddenByFilters > 0) {
    sentences.push(`${hiddenByFilters} selected player${hiddenByFilters > 1 ? 's are' : ' is'} hidden by the current filters.`);
  }
  const absent = namesNotInSeason(season, state.selected);
  if (absent.length) sentences.push(`Not in ${seasonText()}: ${absent.join(', ')}.`);
  $('selection-note').textContent = sentences.join(' ');
  $('selection-note').hidden = sentences.length === 0;
}

// The legend names the five color steps for the current mode and says which players the numbers are over (see rankPoolOf).
// "among rows shown" is the usual case and is dropped on a phone to save room; the all-players wording stays, because
// there the numbers are not over the rows on screen.
function renderLegend() {
  const { modeName, scope, overAllPlayers } = legendWording();
  const percentile = state.rankMode === 'percentile';
  $('legend').innerHTML = `<em>${modeName}</em><span class="legend-scope${overAllPlayers ? '' : ' is-usual'}">among ${scope}:</span>` +
    COLOR_STEPS.map((step, index) => `<span class="rank r${index + 1}">${percentile ? step.percentiles : step.word}</span>`).join('') +
    (aggregated() ? '<span class="fewer-key">italic = fewer seasons</span>' : '');
}

// Which numbers sit beside the values and over which rows: the legend and the margin note's rank key say the same.
function legendWording() {
  const everyone = state.multi ? 'all players in the selected seasons' : state.bestX ? `all players with a Best ${state.bestXCount} row` : 'all players this season';
  const overAllPlayers = ranksOverDefaultView(state.filters);
  return {
    modeName: state.rankMode === 'percentile' ? 'Percentile' : 'Rank',
    scope: overAllPlayers ? `${everyone} (${state.compare ? 'compare view' : 'name search'})` : 'rows shown',
    overAllPlayers,
  };
}

// On a computer the legend is the table's key on the caption line; on a phone it keeps its own line under the filter fields.
function placeLegend() {
  (phone.matches ? $('filters') : $('caption')).append($('legend'));
}

// The margin note replaces the legend while the window leaves room for it (desktop only; the table block's width is already set).
// It is written again whenever the table is, so it keeps its scroll position unless the sorted column changed.
function renderMarginNote() {
  const note = $('margin-note');
  const spareRoom = marginNoteSpareRoom($('table-block'));
  const shown = view !== null && !phone.matches && spareRoom >= 0;
  note.hidden = !shown;
  $('table-block').classList.toggle('has-margin-note', shown);
  if (!shown) {
    swarmNote?.hide();   // not set up yet when the site data itself failed to load
    return;
  }
  note.style.marginLeft = `${marginNoteOffset(spareRoom)}px`;
  const key = state.sort.key;
  const column = columnsByKey.get(key);
  const entry = glossary.entries[key];
  const { modeName, scope } = legendWording();
  const scroller = $('margin-note-scroll');
  const scrollTop = key === noteColumnKey ? scroller.scrollTop : 0;
  noteColumnKey = key;
  noteColouredRows = new Set(narrowByAppliedColumnFilters(state.filters, rankPoolRows, rankPoolRows));
  const swarm = swarmSection(column);
  scroller.innerHTML = marginNoteHtml({
    column,
    entry,
    link: entry.link ?? glossaryLink(key),
    rankHeading: `${modeName}, among ${scope}`,
    rankMode: state.rankMode,
    swarm: swarm?.section ?? null,
  });
  scroller.scrollTop = scrollTop;
  swarmNote.show(swarm?.layout ?? null);
}

// ---------- the swarm in the margin note ----------
// The swarm is laid out over the season's default view (no filters), once per column and width, so a filter changes the dots' colors
// and never their places.
function defaultViewOf(seasonFile) {
  if (!swarmCache.has(seasonFile)) swarmCache.set(seasonFile, { rows: filterRows(seasonFile, emptyFilters()), layouts: new Map() });
  return swarmCache.get(seasonFile);
}

function swarmLayoutOf(column, width) {
  const { rows, layouts } = defaultViewOf(season);
  const id = `${column.key}@${width}`;
  if (!layouts.has(id)) {
    const values = season.cols[column.key];
    const entries = rows.filter((row) => values[row] !== null).map((row) => ({ row, value: values[row] }));
    layouts.set(id, entries.length ? layoutSwarm(entries, column.rank, width) : null);
  }
  return layouts.get(id);
}

// The league's published box for the season on screen. Single seasons only (the box files hold one box per season); the file is fetched
// once, and the note is written again when it arrives.
function seasonBoxOf(column) {
  if (aggregated()) return null;
  const id = `${state.type}/${column.key}`;
  if (!boxFiles.has(id)) {
    boxFiles.set(id, null);   // "asked for": a failed or missing file simply leaves the swarm without its box
    loadBoxes(state.type, column.key).then((boxes) => {
      boxFiles.set(id, boxes);
      if (season) renderMarginNote();   // not while another season is loading: the note then has no season to draw
    }, () => {});
  }
  const boxes = boxFiles.get(id);
  const index = boxes ? boxes.seasons.indexOf(state.season) : -1;
  if (index < 0 || boxes.n[index] === 0) return null;
  return { q1: boxes.q1[index], med: boxes.med[index], q3: boxes.q3[index], lo: boxes.lo[index], hi: boxes.hi[index] };
}

// Rows to point out with a ring: the players of the compare view, or the rows that match a name search.
function ringedRows() {
  if (state.compare) return rowsOfSelected(season, state.selected);
  return state.filters.search.trim() ? new Set(shownRows) : new Set();
}

// What the note's swarm section needs: its layout (for the hover) and the section's content. Null for a column with nothing to draw.
function swarmSection(column) {
  if (column.format === 'text') return null;
  const layout = swarmLayoutOf(column, Math.floor($('margin-note-scroll').clientWidth));
  if (!layout) return null;
  const rankTable = view.rankTables.get(column.key);   // none for a column with no better or worse
  const ringed = ringedRows();
  const box = seasonBoxOf(column);
  const dotClass = (row) => {
    const look = !noteColouredRows.has(row) ? 'hidden' : rankTable ? `s${colorStep(rankTable, season.cols[column.key][row], state.rankMode)}` : 's0';
    return ringed.has(row) ? `${look} ringed` : look;
  };
  const total = defaultViewOf(season).rows.length;
  return {
    layout,
    section: {
      headText: shownRows.length < total ? `${shownRows.length} of ${total} players shown` : `All ${total} players · one dot each`,
      svgHtml: swarmHtml({ layout, column, box, dotClass, label: `${columnLabel(column)}: one dot for each of the ${shownRows.length} rows shown, best at the top` }),
      hasBox: box !== null,
      hasHiddenRows: layout.dots.some((dot) => !noteColouredRows.has(dot.row)),
    },
  };
}

// The value, name and rank the swarm's marker shows for a row (the same value and number as the row's cell in the table).
function describeSwarmRow(row) {
  const column = columnsByKey.get(state.sort.key);
  const value = season.cols[column.key][row];
  const rankTable = view.rankTables.get(column.key);
  const ranked = rankTable && noteColouredRows.has(row);
  return {
    valueText: formatValue(value, column),
    name: season.cols.Player[row],
    rank: ranked ? { number: shownNumber(rankTable, value, state.rankMode), step: colorStep(rankTable, value, state.rankMode) } : null,
  };
}

// Marks the table row that belongs to the dot under the pointer (null removes the mark).
function linkTableRow(row) {
  $('grid').querySelector('tr.is-linked')?.classList.remove('is-linked');
  if (row === null) return;
  $('grid').querySelector(`[data-player="${season.id[row]}"]`)?.closest('tr').classList.add('is-linked');
}

function wireMarginNote() {
  swarmNote = setUpSwarmNote({
    scroller: $('margin-note-scroll'),
    edgeTag: $('margin-note-tag'),
    fade: $('margin-note-fade'),
    grid: $('grid'),
    host: {
      rowOfTableRow: (tableRow) => season.id.indexOf(Number(tableRow.querySelector('[data-player]').dataset.player)),
      describeRow: describeSwarmRow,
      linkRow: linkTableRow,
    },
  });
}

// Names the columns of this tab that have no data for the season and are therefore left out (partly empty tabs only;
// a fully empty tab gets its own panel).
function renderNotice() {
  const tab = currentTab();
  const emptyNames = tab.columns.filter((column) => emptyKeys.has(column.key)).map((column) => columnLabel(columnsByKey.get(column.key)));
  const partlyEmpty = emptyNames.length > 0 && emptyNames.length < tab.columns.length;
  $('notice').innerHTML = partlyEmpty
    ? `<b>${emptyNames.length} of ${tab.columns.length} columns</b> in this tab have no data for ${escapeHtml(seasonText())} and are not shown: ${escapeHtml(emptyNames.join(', '))}.`
    : '';
  $('notice').hidden = !partlyEmpty;
}

function showPanel(html) {
  hideBusy();
  view = null;
  $('table-wrap').hidden = true;
  $('state-panel').innerHTML = html;
  $('state-panel').hidden = false;
  renderMarginNote();   // there is no sorted table to explain
}

// Multi loading or load error: the table on screen is dimmed and a message sits on top of it.
function showBusy(html, isError) {
  $('panel').classList.add('is-busy');
  $('table-wrap').classList.add('is-dim');
  $('loading-bar').hidden = isError;
  $('overlay').classList.toggle('is-error', isError);
  $('overlay').innerHTML = html;
  $('overlay').hidden = false;
}

function hideBusy() {
  $('panel').classList.remove('is-busy');
  $('table-wrap').classList.remove('is-dim');
  $('loading-bar').hidden = true;
  $('overlay').hidden = true;
}

// A search that finds nobody because of Min seasons gets its own message and a one-click fix.
function nothingToShowHtml() {
  if (state.bestX) return emptyStateHtml(state.bestXCount, state.type === 'po' ? 'Playoffs' : 'Regular Season');
  const withoutMinSeasons = { ...state.filters, minSeasons: 1 };
  const blamesMinSeasons = state.filters.minSeasons > 1 && rowsPassingFilters(withoutMinSeasons).rows.length > 0;
  return blamesMinSeasons ? noMinSeasonsHtml(state.filters.minSeasons, state.ticked.length) : noResultsHtml();
}

function renderMain() {
  const tab = currentTab();
  tooltip.hide();
  hint.hide();
  if (tabIsEmpty(tab, emptyKeys)) {
    const otherSeason = aggregated() ? undefined : newestSeasonWithData(manifest, tab, state.type, state.season);
    showPanel(emptyTabHtml(tab.name, seasonText(), otherSeason));
  } else if (shownRows.length === 0) {
    showPanel(nothingToShowHtml());
  } else {
    renderTable(tab);
  }
}

function renderTable(tab) {
  const { shownKeys } = splitPickedColumns(tab, picksOf(tab), emptyKeys);
  const shownInfoKeys = currentInfoColumns().map((column) => column.key).filter((key) => infoPicksOf(tab).has(key));
  const columns = [PLAYER_KEY, ...shownInfoKeys, ...shownKeys].map((key) => columnsByKey.get(key));
  ensureSortColumn(tab, columns, shownKeys);

  const rows = sortRows(shownRows, season, columnsByKey.get(state.sort.key), state.sort.direction);
  const rankTables = buildRankTables(columns, season, rankPoolRows);
  const rankDigits = new Map([...rankTables].map(([key, rankTable]) => [key, widestNumberDigits(rankTable, state.rankMode)]));
  // The Average row is over the same players as the ranks (rankPoolOf), so a searched or compared player is read against the default view.
  const averages = averageValues(season, columns, rankPoolRows);
  // The funnels are on a computer's headers only: a phone sets column filters in the Filters panel and keeps its headers as they were.
  const columnFilterTools = phone.matches ? null : {
    textByKey: new Map(columnFilterEntries().map((entry) => [entry.key, entry.text])),
    atLimit: atColumnFilterLimit(),
  };
  view = { columns, infoKeys: new Set(shownInfoKeys), season, rows, rankTables, rankMode: state.rankMode, rankDigits, averages, selected: state.selected, sort: state.sort, bannerTitles, glossary, columnFilterTools };

  // The columns are measured before the new rows go in: the browser then styles and lays out those thousands of cells once, with their
  // final spacing and widths, instead of once with the old ones and again with the new.
  $('state-panel').hidden = true;
  $('table-wrap').hidden = false;
  const plan = planTable();
  $('grid').innerHTML = tableHtml(view);
  applyPlan(plan);
}

// Plans the columns of the table on screen. The block is only as wide as the table it held last, so it first gets its full room
// back: the table may fill the whole window, whatever its width was before.
function planTable() {
  $('table-block').style.removeProperty('--table-width');
  return planColumns($('table-wrap'), $('table-wrap').parentElement, view, phone.matches);
}

// Writes a plan into the table, then makes the block as wide as the table box (css/site.css sets the 900px minimum). Columns that fill
// the window leave the block at the window's width. The margin note depends on both the sort and the room, so it is redone here.
function applyPlan(plan) {
  applyColumns($('grid'), $('table-wrap'), plan);
  if (plan.boxWidth !== null) $('table-block').style.setProperty('--table-width', `${plan.boxWidth}px`);
  lastFit = plan.decision;
  renderMarginNote();
}

// A sort the visitor picked with a header click stays while its column is on screen. Any other sort is chosen again on every
// draw by the tab's rule: the headline column when it is shown, else the tab's first shown stat column (MP when the visitor
// hid them all). So a column that is missing from one season (or hidden) does not leave its fallback sort behind. When a picked
// sort's column leaves the screen, the sort goes back to the rule.
function ensureSortColumn(tab, columns, shownStatKeys) {
  if (state.sortPicked && columns.some((column) => column.key === state.sort.key)) return;
  state.sortPicked = false;
  const headlineKey = shownStatKeys.includes(tab.default_sort) ? tab.default_sort : null;
  const sortColumn = columnsByKey.get(headlineKey ?? shownStatKeys[0] ?? 'MP');
  state.sort = { key: sortColumn.key, direction: naturalSortDirection(sortColumn) };
}

// After a resize or when the web font arrives: measure the table on screen again.
function fitCurrentTable() {
  if (!view) return;
  applyPlan(planTable());
}

// Both combined-season modes leave out the columns that cannot be averaged, and the picker says so.
function pickerNoteHtml() {
  if (state.multi) return '<p class="pk-note">Columns that cannot be averaged are not listed in Multi.</p>';
  return state.bestX ? BEST_X_PICKER_NOTE_HTML : '';
}

function renderPicker() {
  const tab = currentTab();
  $('picker-body').innerHTML = pickerHtml(tab, picksOf(tab), currentInfoColumns(), infoPicksOf(tab), emptyKeys, columnsByKey, bannerTitles) +
    pickerNoteHtml();
  updatePickerLabel();
}

function updatePickerLabel() {
  const tab = currentTab();
  $('picker-btn').textContent = pickerLabel(tab, picksOf(tab), emptyKeys);
}

function closePicker() {
  $('picker').hidden = true;
  $('picker-btn').setAttribute('aria-expanded', 'false');
}

// ---------- actions ----------
function setSeason(label) {
  state.season = label;
  return showSelection();
}

// Regular season <-> playoffs. Single mode falls back to the newest season if this one has no file; Multi keeps the ticked
// seasons that exist and says so when it drops one (2026-27 has no playoffs yet); Best X looks at every season of the new type.
function setType(type) {
  const available = manifest.seasons[type];
  hideFlash();
  state.type = type;
  if (state.bestX) return showSelection();
  if (!state.multi) {
    if (!available.includes(state.season)) state.season = available[0];
    return showSelection();
  }
  const dropped = state.ticked.filter((label) => !available.includes(label));
  state.ticked = state.ticked.filter((label) => available.includes(label));
  if (state.ticked.length === 0) state.ticked = [available[0]];
  if (dropped.length) showFlash(`${dropped.join(', ')} ${dropped.length > 1 ? 'have' : 'has'} no ${typeWord()}, dropped.`);
  return showSelection();
}

// The Multi switch. Turning it on starts from the season the visitor was viewing; turning it off returns to the newest
// ticked season. Team and Age filters have no meaning across seasons, so entering Multi clears them.
// Leaving Multi resets Min MP to the season's floor and clears Min GP: in Multi they are totals, which mean something else for one season.
function setMulti(on) {
  if (on === state.multi) return;
  hideFlash();
  closeSeasonList(false);
  const filters = state.filters;
  if (on) {
    const hadTeamOrAge = filters.team !== '' || filters.ageMin !== null || filters.ageMax !== null;
    if (state.bestX) leaveBestX();   // the two modes are never on together
    state.multi = true;
    state.ticked = [state.season];
    filters.team = '';
    filters.ageMin = null;
    filters.ageMax = null;
    if (hadTeamOrAge) showFlash('Team and Age filters were cleared for Multi.');
  } else {
    state.multi = false;
    state.season = state.ticked[0];
    filters.minSeasons = 1;
    filters.minMp = null;   // Min MP and Min GP meant totals across seasons; as per-season limits they would hide almost everyone
    filters.minGp = null;
    if (state.ticked.length > 1) showFlash(`Back to a single season: ${state.season}, the newest of your ticked seasons.`);
  }
  return showSelection();
}

// The Best X switch. Like Multi it clears the Team and Age filters, which mean nothing for a row that spans several teams and ages.
// Min MP and Min GP are kept: in Best X they are window totals. Coming from Multi, the season to return to later is the one that
// leaving Multi would have gone back to (its newest ticked season).
function setBestX(on) {
  if (on === state.bestX) return;
  hideFlash();
  closeSeasonList(false);
  const filters = state.filters;
  if (on) {
    const hadTeamOrAge = filters.team !== '' || filters.ageMin !== null || filters.ageMax !== null;
    if (state.multi) {
      state.season = state.ticked[0];
      state.multi = false;
    }
    state.bestX = true;
    filters.team = '';
    filters.ageMin = null;
    filters.ageMax = null;
    filters.minSeasons = 1;
    if (hadTeamOrAge) showFlash(FLASH_TEXT);
  } else {
    leaveBestX();
    filters.minMp = null;   // as in Multi: window totals would hide almost everyone as limits on one season
    filters.minGp = null;
  }
  return showSelection();
}

// Back to the season viewed before Best X, or the newest one if this season type has no file for it (2026-27 has no playoffs yet).
function leaveBestX() {
  state.bestX = false;
  const available = manifest.seasons[state.type];
  if (!available.includes(state.season)) state.season = available[0];
}

function setBestXCount(count) {
  if (count === state.bestXCount || count < MIN_X || count > MAX_X) return;
  state.bestXCount = count;
  return showSelection();
}

// A press on the stepper. The button that reaches a limit goes disabled, which would drop keyboard focus, so focus moves to the other one.
function stepBestX(change) {
  setBestXCount(state.bestXCount + change);
  const pressed = $(change < 0 ? 'best-x-fewer' : 'best-x-more');
  if (pressed.disabled) $(change < 0 ? 'best-x-more' : 'best-x-fewer').focus();
}

// ---------- the season checklist (Multi) ----------
// The master list of seasons is the regular-season one; playoffs have the same seasons minus those not played yet.
function renderSeasonList() {
  $('sp-list').innerHTML = checklistHtml(manifest.seasons.rs, manifest.seasons[state.type], seasonDraft);
  $('sp-count').textContent = `${seasonDraft.size} selected`;
}

function openSeasonList() {
  seasonDraft = new Set(state.ticked);
  renderSeasonList();
  $('season-pop').hidden = false;
  $('season-btn').setAttribute('aria-expanded', 'true');
  $('backdrop').hidden = !phone.matches;
  $('sp-list').querySelector('input:not(:disabled)')?.focus();
}

function closeSeasonList(returnFocus) {
  $('season-pop').hidden = true;
  $('backdrop').hidden = true;
  $('season-btn').setAttribute('aria-expanded', 'false');
  if (returnFocus) $('season-btn').focus();
}

function applySeasonList() {
  const picked = manifest.seasons.rs.filter((label) => seasonDraft.has(label));   // newest first
  closeSeasonList(true);
  if (picked.join() === state.ticked.join()) return;
  setTicked(picked);
}

function setTicked(labels) {
  state.ticked = labels;
  return showSelection();
}

function showFlash(text) {
  $('flash').innerHTML = `<span>${escapeHtml(text)}</span><button type="button" data-dismiss-flash aria-label="Dismiss">&times;</button>`;
  $('flash').hidden = false;
}

function hideFlash() {
  $('flash').hidden = true;
}

function setTab(name) {
  if (!findTab(manifest, name)) return;
  state.tab = name;
  resetTableScroll();
  updateTabs($('tabs'), $('tab-select'), manifest.tabs, state.tab, emptyKeys);
  $('panel').setAttribute('aria-labelledby', `tab-${manifest.tabs.findIndex((tab) => tab.name === name)}`);
  renderPicker();
  renderResults();
}

function numberOrNull(raw) {
  if (raw === '' || raw === null) return null;
  const number = Number(raw);
  return Number.isNaN(number) ? null : number;
}

function setFilter(name, raw) {
  if (!season) return;
  const filters = state.filters;
  if (name === 'pos' || name === 'team' || name === 'search') {
    filters[name] = raw ?? '';
  } else if (name === 'minSeasons') {
    filters.minSeasons = Number(raw);
  } else {
    let number = numberOrNull(raw);
    // The minutes filter cannot go below the data's own floor; "no minimum" is the same as the floor.
    if (name === 'minMp' && number !== null && number <= minMpFloor()) number = null;
    if (name === 'minGp' && number !== null && number <= 0) number = null;
    filters[name] = number;
  }
  renderResults();
}

function clearFilter(chipName) {
  if (chipName === 'compare') {
    showAll();
    $('table-wrap').focus({ preventScroll: true });   // the Compare button is disabled again, so it cannot take focus
    return;
  }
  const fresh = emptyFilters();
  for (const name of chipName === 'age' ? ['ageMin', 'ageMax'] : [chipName]) state.filters[name] = fresh[name];
  renderResults();
  syncFilterInputs(true);
  // After removing a chip, focus goes to its control, or to the Filters button while the phone filters are collapsed.
  const control = $(INPUT_OF_CHIP[chipName]);
  (control.offsetParent !== null ? control : $('filters-btn')).focus({ preventScroll: true });
}

// Reset clears the filters, the ticked players and the compare view.
function resetFilters() {
  state.filters = emptyFilters();
  columnFilterBox.close(false);
  state.selected.clear();
  state.compare = false;
  renderResults();
  syncFilterInputs(true);
}

// "Show all" (button or chip): leaves the compare view and unticks every player, so the Compare button starts over at 0.
function showAll() {
  state.selected.clear();
  setCompare(false);
}

function setCompare(on) {
  if (on && state.selected.size < 2) return;   // the button is disabled in this case
  state.compare = on;
  resetTableScroll();
  renderResults();
}

// Ticking a player. In the full table only the controls change (the table stays as it is, so scroll and focus are kept);
// in the compare view the row leaves the table, and with fewer than two players left the compare view ends.
function toggleSelected(entityId, name, on) {
  const inCompareView = state.compare;
  const box = $('grid').querySelector(`.pick-input[data-id="${entityId}"]`);
  if (box) box.checked = on;   // already so when the click came from the box itself
  if (on) state.selected.set(entityId, name); else state.selected.delete(entityId);
  if (state.selected.size < 2) state.compare = false;
  if (inCompareView) {
    renderResults();
    return;
  }
  renderCompareControls();
  renderSelectionNote(0);
}

function sortBy(key, direction) {
  if (!season) return;   // the table on screen is dimmed while Multi loads
  const column = columnsByKey.get(key);
  const sameColumn = state.sort && state.sort.key === key;
  const flipped = state.sort && state.sort.direction === 'asc' ? 'desc' : 'asc';
  state.sort = { key, direction: direction ?? (sameColumn ? flipped : naturalSortDirection(column)) };
  state.sortPicked = true;
  renderMain();
  renderCaption();
  $('grid').querySelector(`[data-sort="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });   // the header was re-rendered
}

function setRankMode(mode) {
  state.rankMode = mode;
  rememberRankMode(mode);
  syncRankModeControls();
  renderLegend();
  renderStamp();   // it names "percentiles" while that mode is on
  if (season) renderMain();
}

// The switch buttons and the body class that styles the numbers as chips.
function syncRankModeControls() {
  for (const button of document.querySelectorAll('[data-rank-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.rankMode === state.rankMode));
  }
  document.body.classList.toggle('percentile-mode', state.rankMode === 'percentile');
}

// `tabName` is the table's own tab, or the player tile's (it shares the choice).
function pickColumns(action, tabName = state.tab) {
  const tab = findTab(manifest, tabName);   // the full tab: a Default or All pick also covers columns Multi hides
  const wanted = (column) => action === 'all' || (action === 'default' && column.default_visible);
  state.picks.set(tab.name, new Set(tab.columns.filter(wanted).map((column) => column.key)));
  // None hides the player-info columns too (only Player stays); Default and All bring them back.
  state.infoPicks.set(tab.name, action === 'none' ? new Set() : allInfoPicks());
  renderPicker();
  renderResults();
}

// Phone only (CSS, 640px and below): collapsed hides the filter fields so the table gets the screen.
function setFiltersOpen(open) {
  state.filtersOpen = open;
  document.body.classList.toggle('filters-closed', !open);
  $('filters-btn').setAttribute('aria-expanded', String(open));
}

// ---------- events ----------
function wireTabs() {
  $('tabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (button) setTab(button.dataset.tab);
  });
  wireTabKeys($('tabs'), manifest.tabs, () => state.tab, setTab);
  $('tab-select').addEventListener('change', (event) => setTab(event.target.value));
}

function wireToolbar() {
  for (const button of document.querySelectorAll('[data-type]')) {
    button.addEventListener('click', () => { if (button.dataset.type !== state.type) setType(button.dataset.type); });
  }
  for (const button of document.querySelectorAll('[data-rank-mode]')) {
    button.addEventListener('click', () => { if (button.dataset.rankMode !== state.rankMode) setRankMode(button.dataset.rankMode); });
  }
  $('season').addEventListener('change', (event) => setSeason(event.target.value));
  $('multi-switch').addEventListener('click', () => setMulti(!state.multi));
  $('best-x-switch').addEventListener('click', () => setBestX(!state.bestX));
  $('best-x-fewer').addEventListener('click', () => stepBestX(-1));
  $('best-x-more').addEventListener('click', () => stepBestX(1));
  $('filters-btn').addEventListener('click', () => setFiltersOpen(!state.filtersOpen));
  $('compare-btn').addEventListener('click', () => { if (state.compare) showAll(); else setCompare(true); });

  // A field that is hidden in the current mode (Team and Age in Multi, Min seasons in a single season) must not change
  // the filters: the data on screen has no such column, and the value would linger into the next mode.
  const filterFor = (target) => (target.closest('[data-filter][hidden]') ? undefined : FILTER_OF_INPUT[target.id]);
  $('filters').addEventListener('input', (event) => {
    const name = filterFor(event.target);
    if (!name) return;
    // While typing, wait until the minutes value is valid; the change event below snaps it back otherwise.
    if (name === 'minMp' && event.target.value !== '' && Number(event.target.value) < minMpFloor()) return;
    setFilter(name, event.target.value);
  });
  $('filters').addEventListener('change', (event) => {
    const name = filterFor(event.target);
    if (!name) return;
    setFilter(name, event.target.value);
    syncFilterInputs(true);
  });

  // A phone chip and a field's "x" both remove one filter.
  for (const id of ['chips', 'filters']) {
    $(id).addEventListener('click', (event) => {
      const remover = event.target.closest('[data-clear]');
      if (remover) clearFilter(remover.dataset.clear);
    });
  }
  document.addEventListener('click', (event) => {
    const resetControl = event.target.closest('[data-reset]');
    if (!resetControl) return;
    resetFilters();
    // The bar's Reset hides itself once nothing is set. A keyboard press (a click with detail 0) would drop focus to the page,
    // so it moves to the first field instead; a mouse click leaves focus alone.
    if (resetControl === $('reset') && event.detail === 0) $('f-q').focus({ preventScroll: true });
  });
  $('flash').addEventListener('click', (event) => {
    if (event.target.closest('[data-dismiss-flash]')) hideFlash();
  });
  wireColumnFilterControls();
}

// The column filters outside the table: the items (under the bar, in the phone panel, under the phone's control row) and the phone's list.
function wireColumnFilterControls() {
  document.addEventListener('click', (event) => {
    const edit = event.target.closest('[data-cf-edit]');
    const remove = event.target.closest('[data-cf-remove]');
    if (edit) openColumnFilterBox(edit.dataset.cfEdit, edit, 'item');
    if (remove) removeColumnFilter(remove.dataset.cfRemove);
  });
  $('cf-add').addEventListener('change', (event) => {
    const key = event.target.value;
    event.target.value = '';
    if (key) openColumnFilterBox(key, $('cf-add'), 'item');
  });
}

function wireSeasonList() {
  $('season-btn').addEventListener('click', () => { if ($('season-pop').hidden) openSeasonList(); else closeSeasonList(false); });
  $('season-apply').addEventListener('click', applySeasonList);
  $('season-cancel').addEventListener('click', () => closeSeasonList(true));
  $('backdrop').addEventListener('click', () => closeSeasonList(true));
  phone.addEventListener('change', () => closeSeasonList(false));   // the popover and the sheet are different layouts

  $('sp-list').addEventListener('change', (event) => {
    const label = event.target.dataset.season;
    if (event.target.checked) seasonDraft.add(label); else seasonDraft.delete(label);
    renderSeasonList();   // redraws the rows, so the one remaining ticked box can be disabled
    $('sp-list').querySelector(`input[data-season="${label}"]:not(:disabled)`)?.focus();
  });
  $('sp-list').addEventListener('keydown', (event) => {   // arrow keys move between the boxes
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const boxes = [...$('sp-list').querySelectorAll('input:not(:disabled)')];
    const next = boxes[boxes.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) { event.preventDefault(); next.focus(); }
  });
  document.addEventListener('click', (event) => {   // a click elsewhere closes the list without applying
    if (!$('season-pop').hidden && !event.target.closest('#season-multi')) closeSeasonList(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('season-pop').hidden) closeSeasonList(true);
  });
}

function wirePicker() {
  $('picker-btn').addEventListener('click', () => {
    const opening = $('picker').hidden;
    $('picker').hidden = !opening;
    $('picker-btn').setAttribute('aria-expanded', String(opening));
  });
  $('picker').addEventListener('click', (event) => {
    const action = event.target.closest('[data-pick-action]');
    if (action) pickColumns(action.dataset.pickAction);
  });
  $('picker').addEventListener('change', (event) => {
    const infoKey = event.target.dataset.infoPick;
    const key = infoKey ?? event.target.dataset.pick;
    const picks = infoKey ? infoPicksOf(currentTab()) : picksOf(currentTab());
    if (event.target.checked) picks.add(key); else picks.delete(key);
    updatePickerLabel();
    renderResults();
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('#picker, #picker-btn')) closePicker();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('picker').hidden) { closePicker(); $('picker-btn').focus(); }
  });
}

function wireTable() {
  $('grid').addEventListener('change', (event) => {
    const box = event.target.closest('.pick-input');
    if (!box) return;
    const entityId = Number(box.dataset.id);
    const inCompareView = state.compare;
    toggleSelected(entityId, season.cols.Player[season.id.indexOf(entityId)], box.checked);
    if (inCompareView) $('table-wrap').focus({ preventScroll: true });   // the ticked row was re-rendered away
  });
  $('grid').addEventListener('click', (event) => {
    const funnel = event.target.closest('[data-funnel]');
    if (funnel) {
      if (funnel.getAttribute('aria-disabled') !== 'true') openColumnFilterBox(funnel.dataset.funnel, funnel, 'header');
      return;
    }
    const headerCell = event.target.closest('thead th[data-key]');   // anywhere in the header cell sorts, except on its "i" button
    if (headerCell && !event.target.closest('.info')) sortBy(headerCell.dataset.key);
    const playerLink = event.target.closest('[data-player]');
    const opensNewTab = event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0;
    if (playerLink && !opensNewTab) {
      event.preventDefault();
      playerTile.open(playerLink.dataset.player, playerLink, {
        windowToMark: season?.windowsByPlayer?.get(Number(playerLink.dataset.player)),   // only a Best X table has windows; during a reload there is no table yet
        seasonsInView: state.bestX ? null : activeSeasons(),   // the card's Standouts season is the player's best of these (a Best X row has its window instead)
      });
    }
  });
  $('panel').addEventListener('click', (event) => {   // the message panels and the Multi loading overlay
    const jump = event.target.closest('[data-switch-season]');
    if (jump) setSeason(jump.dataset.switchSeason);
    if (event.target.closest('[data-retry]')) showSelection();
    if (event.target.closest('[data-fix-min-seasons]')) setFilter('minSeasons', 1);   // Min seasons was the only reason nobody matched
  });
  $('table-wrap').addEventListener('scroll', () => tooltip.hide());
  markWhileHiddenOnRight($('table-wrap'), $('table-wrap'), 'has-more-columns', [$('grid')]);   // the box fades at its right edge while columns are out of sight
  document.querySelectorAll('.table-wrap, .quiet-box').forEach(markWhilePointerOver);   // the tables, the column lists, the season list and the player tile: their scroll bars show on hover

  let resizeTimer;
  window.addEventListener('resize', () => {
    tooltip.hide();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitCurrentTable, RESIZE_DELAY_MS);
  });
  document.fonts.addEventListener('loadingdone', () => {   // measure again once the web font has arrived
    forgetMeasurements();
    fitCurrentTable();
  });
}

// ---------- test hook for QA (documented in README.md) ----------
// Works for any column of the season file, shown or not; the number is over the rank pool. Null when the row is hidden by
// the filters or the column has no number for it.
function numberOver(entityId, key, lookup) {
  const row = season.id.indexOf(entityId);
  const column = columnsByKey.get(key);
  const value = season.cols[key][row];
  if (!shownRows.includes(row) || column.rank === 'none' || column.format === 'text' || value === null) return null;
  return lookup(buildRankTable(season.cols[key], rankPoolRows, column.rank), value);
}

function installTestHook() {
  window.AH_TEST = {
    setTab,
    setFilter: (name, value) => { setFilter(name, value); syncFilterInputs(true); },
    resetFilters,
    setColumnFilter: (filter) => applyColumnFilter({ mode: 'value', from: null, to: null, ...filter }),   // { key, mode, from, to }
    removeColumnFilter,
    sortBy,
    setSeason,
    setType,
    setMulti,
    setBestX,
    setBestXCount,
    // Every player's best window as best-x.js finds it, whatever mode is on screen: [{ EntityId, seasons, skipped }] (labels, oldest first).
    windowsOf: async (seasonType, size) => findWindows(manifest, seasonType, size, await loadLabeled(seasonType, manifest.seasons[seasonType]))
      .map(({ entityId, seasons, skipped }) => ({ EntityId: entityId, seasons: seasons.map((entry) => entry.label), skipped })),
    setTicked: (labels) => setTicked(manifest.seasons.rs.filter((label) => labels.includes(label))),   // any order; stored newest first
    openSeasonList,
    setTheme: (theme) => { if (document.documentElement.dataset.theme !== theme) $('theme').click(); },
    setFiltersOpen,
    pickColumns,
    visibleRows: () => (view ? view.rows.map((row) => season.id[row]) : []),
    visibleColumns: () => (view ? view.columns.map((column) => column.key) : []),
    lastFit: () => lastFit,
    setRankMode,
    select: (entityId, on = true) => toggleSelected(entityId, season.cols.Player[season.id.indexOf(entityId)], on),   // a player of the season on screen
    setCompare,
    showAll,
    openPlayer: (entityId, windowToMark) => playerTile.open(entityId, null, { windowToMark }),   // without a window, like a link or a single-season row
    playerTile: () => playerTile.state(),
    data: () => (season ? { id: season.id, cols: season.cols, contributed: season.contributed ? Object.fromEntries([...season.contributed].map(([key, counts]) => [key, Array.from(counts)])) : null } : null),   // every cell of the data on screen (all columns, all players)
    rankOf: (entityId, key) => numberOver(entityId, key, lookupRank),
    percentileOf: (entityId, key) => numberOver(entityId, key, lookupPercentile),
    state: () => ({
      type: state.type, season: state.season, multi: state.multi, ticked: [...state.ticked], bestX: state.bestX, bestXCount: state.bestXCount, tab: state.tab, status, sort: state.sort, filtersOpen: state.filtersOpen, rankMode: state.rankMode, compare: state.compare, selected: [...state.selected.keys()], compareEnabled: !$('compare-btn').disabled,
      filters: { ...state.filters, columnFilters: state.filters.columnFilters.map((filter) => ({ ...filter })) }, shown: shownRows.length, total: season ? season.n : 0,
    }),
  };
}

// ---------- start ----------
// The Best X words that sit in the page's own markup (index.html holds the controls without their text; the copy lives in best-x-copy.js).
function fillBestXCopy() {
  $('best-x-switch').dataset.tip = SWITCH_TIP.text;
  $('best-x-switch').dataset.tipHref = SWITCH_TIP.href;
  $('best-x-switch').dataset.tipLinkText = SWITCH_TIP.linkText;
  $('best-x-picker').setAttribute('aria-label', PICKER_LABEL);
  $('best-x-fewer').setAttribute('aria-label', FEWER_BUTTON_LABEL);
  $('best-x-more').setAttribute('aria-label', MORE_BUTTON_LABEL);
}

async function start() {
  try {
    [manifest, glossary] = await Promise.all([loadManifest(), loadGlossary()]);
  } catch (error) {
    showPanel(errorHtml('the site data'));
    $('state-panel').addEventListener('click', () => location.reload());   // without the manifest nothing else works
    return;
  }
  // Real bounds make the first arrow press in an empty Age box land on the youngest age in the data, not on 0.
  const [youngestAge, oldestAge] = manifest.age_range;
  for (const id of ['f-age-min', 'f-age-max']) {
    $(id).min = youngestAge;
    $(id).max = oldestAge;
  }
  columnsByKey = indexColumnsByKey(manifest);
  singleInfoColumns = manifest.base_columns.filter((key) => key !== PLAYER_KEY).map((key) => columnsByKey.get(key));
  bannerTitles = indexBannerTitles(glossary);
  addRoleLabels(manifest, glossary);
  // The Seasons column exists only in Multi, so neither data file lists it. Registering it here lets the table, the
  // column fitter and the header tooltip treat it like any other column.
  columnsByKey.set(SEASONS_KEY, SEASONS_COLUMN);
  glossary.entries[SEASONS_KEY] = SEASONS_ENTRY;
  fillBestXCopy();

  const requestedTab = new URLSearchParams(location.search).get('tab');   // the glossary links back with ?tab=
  state.tab = findTab(manifest, requestedTab) ? requestedTab : manifest.tabs[0].name;
  buildTabs($('tabs'), $('tab-select'), manifest.tabs, 'tab');
  $('panel').setAttribute('aria-labelledby', `tab-${manifest.tabs.findIndex((tab) => tab.name === state.tab)}`);

  const describeColumn = (key) => ({
    column: columnsByKey.get(key),
    tooltip: glossary.entries[key].tooltip,
    link: glossary.entries[key].link,
  });
  tooltip = setUpTooltip($('tip'), $('grid'), describeColumn);
  columnFilterBox = setUpColumnFilterBox({
    isPhone: () => phone.matches,
    inlineHost: $('cf-inline'),
    describe: describeFilterColumn,
    countWith,
    findAnchor: findBoxAnchor,
    apply: applyColumnFilter,
    remove: removeColumnFilter,
  });
  wireTabs();
  hint = setUpHint($('hint'));
  wireToolbar();
  wireSeasonList();
  wirePicker();
  wireTable();
  wireMarginNote();
  playerTile = setUpPlayerTile({
    manifest,
    columnsByKey,
    glossary,
    describeColumn,
    infoColumns: singleInfoColumns,
    isPhone: () => phone.matches,
    // The tile opens on the tab and season type the visitor is looking at, and shares the rank mode and the column choice.
    tab: () => state.tab,
    type: () => state.type,
    rankMode: () => state.rankMode,
    setRankMode,
    picksOf: (tabName) => picksOf(findTab(manifest, tabName)),
    infoPicksOf: (tabName) => infoPicksOf(findTab(manifest, tabName)),
    picksChanged: () => { renderPicker(); renderResults(); },
    pickColumns,
  });
  // A player found by the search opens on the first tab, Impact, whatever tab the table is on; the table keeps its own tab.
  setUpPlayerSearch({ phone, openPlayer: (entityId, returnFocusTo) => playerTile.open(entityId, returnFocusTo, { startTab: manifest.tabs[0].name }) });
  setUpShortcuts({ phone, cardIsOpen: () => playerTile.state().open, cardShowsStandouts: () => playerTile.state().standouts, cardIsTurned: () => playerTile.state().turned, turnCard: () => playerTile.turnCard(), currentTabIndex: () => manifest.tabs.findIndex((tab) => tab.name === state.tab) });
  installTestHook();
  placeLegend();
  phone.addEventListener('change', placeLegend);
  phone.addEventListener('change', redrawForPhoneChange);
  setFiltersOpen(false);
  syncRankModeControls();

  state.season = manifest.seasons.rs[0];
  playerTile.showFromUrl();   // a link with ?player=<id> opens the page with the tile open
  await showSelection();
  document.body.dataset.ready = 'true';
}

start();
