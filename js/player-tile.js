// The player tile: a panel over the stats page with one player's seasons (a table like the stats table) and, once a
// numeric column is sorted, a box plot per season. The flow, top to bottom:
//   load the player file (data.js) -> pick the columns (tab + picker, shared with the stats table) -> sort -> render the table
//   (player-table.js) -> load that column's box numbers -> render the chart (box-chart.js)
//
// The tile has an address, ?player=<EntityId> next to whatever else is in the URL. Opening it adds a history entry, so the
// browser's Back button (and a phone's back gesture) closes it and lands on the same table view; a link that already has
// the parameter opens the page with the tile open. Nothing on the stats page changes while the tile is open.
//
// Opened from a row of the Best X table, the card also receives that player's window ({ type, x, seasons, skipped }: the season type, the
// number of seasons, and the labels of the counted and of the skipped seasons, oldest first) and marks it: the counted rows of the table,
// the bracket over them in the chart, and the kicker and legend that name it. The marking shows only while the card is on the window's
// season type, and not on the Standouts view. Opened any other way, the card gets no window and nothing is marked.
//
// Besides the category tabs the card has a star tab, first in the row: the Standouts view (standouts-view.js), a chart of the player's Impact
// seasons and his best and worst stats in one season. The card never opens on it by itself; only a link with ?standouts=<season> does (and
// &type=po for the playoffs). The season of the view is chosen when the player file has loaded (see initialStandoutsSeason) and kept while the
// card stays open, also while the visitor looks at a data tab and comes back.
//
// Under the Standouts chart a button turns the card over to its back, the Fingerprint (fingerprint-back.js). The back has no state of its
// own: the player, the season and the season type are the card's, so a change made on either face is a change on both. A link with
// ?fingerprint=<season> (and &type=po) opens the card turned over. However the card closes, it opens face up the next time.
//
// `host` is what the tile shares with the stats page (main.js): the manifest, glossary and column lookups, the tab, season type,
// rank mode and column choice the visitor already made, and the phone breakpoint.
import { loadPlayer, loadBoxes } from './data.js?v=8ede3f750a';
import { findTab, indexRoleBannerTitles } from './columns.js?v=8ede3f750a';
import { columnLabel } from './column-label.js?v=8ede3f750a';
import { buildTabs, updateTabs, wireTabKeys } from './tabs.js?v=8ede3f750a';
import { pickerHtml, pickerLabel } from './picker.js?v=8ede3f750a';
import { naturalSortDirection, sortRows } from './sorting.js?v=8ede3f750a';
import { playerCellRanking } from './ranks.js?v=8ede3f750a';
import { escapeHtml } from './text.js?v=8ede3f750a';
import { playerTableHtml, cardRankDigits } from './player-table.js?v=8ede3f750a';
import { fitCardTable, forgetMeasurements } from './measure.js?v=8ede3f750a';
import { markWhileHiddenOnRight } from './edge-fade.js?v=8ede3f750a';
import { drawBoxChart, chartSectionHtml, chartKeyHtml, chartSubtitle, MIN_CHART_HEIGHT, COMFORTABLE_CHART_HEIGHT, BRACKET_BAND } from './box-chart.js?v=8ede3f750a';
import { saveCardImage } from './card-shot.js?v=8ede3f750a';
import { windowKickerHtml, windowBracketLabels } from './best-x-copy.js?v=8ede3f750a';
import { SEASON_TYPE_NAME, NO_VALUES_NOTICE } from './player-copy.js?v=8ede3f750a';
import { showHeadshot, removeHeadshot } from './headshots.js?v=8ede3f750a';
import { setUpTooltip } from './tooltip.js?v=8ede3f750a';
import { playerStampText, standoutsStampText, fillStampPath, fillStampState } from './stamp.js?v=8ede3f750a';
import { setUpStandoutsView } from './standouts-view.js?v=8ede3f750a';
import { defaultSeason } from './standouts-season.js?v=8ede3f750a';
import { STAR_SVG } from './standouts-html.js?v=8ede3f750a';
import { VIEW_NAME, NO_PICTURE_TITLE } from './standouts-copy.js?v=8ede3f750a';
import { setUpFingerprintBack } from './fingerprint-back.js?v=8ede3f750a';
import { VIEW_NAME as FINGERPRINT_VIEW_NAME } from './fingerprint-copy.js?v=8ede3f750a';

const PLAYER_PARAM = 'player';
const STANDOUTS_PARAM = 'standouts';     // ?standouts=<season> opens the card on the Standouts view
const FINGERPRINT_PARAM = 'fingerprint'; // ?fingerprint=<season> opens it turned over, on the Fingerprint
const TYPE_PARAM = 'type';               // with either, type=po means the playoffs (without it, the regular season)
const SAVE_IMAGE_TITLE = 'Save image of this card';
const SEASON_KEY = 'Season';
const RESIZE_DELAY_MS = 120;
const RESULT_SHOWN_MS = 1500;         // how long a tool button shows its check or cross
const PICKER_GAP_PX = 4;              // the picker sits this far under the Columns button (site.css)
const PICKER_BOTTOM_MARGIN_PX = 12;   // and stops this far above the stamp bar
const PICKER_MIN_HEIGHT_PX = 160;
const CHART_TABLE_SEASONS = 5;        // with the chart open on a computer the table shows this many seasons; the rest scroll inside it
const SHORT_WINDOW_HEIGHT_PX = 700;   // a window this tall or less gets the short header whatever is on the card
const SHORT_HEADER_CLASS = 'short-head';
const NO_EMPTY_COLUMNS = new Set();   // the tile shows every column the visitor picked, with dashes where the player has no value
const NO_GROUP_TITLES = new Map();    // the tile's picker has no group headings

const $ = (id) => document.getElementById(id);

const RANK_LEGEND = ['top 10%', 'next 20%', 'middle 40%', 'next 20%', 'bottom 10%'];
const PERCENTILE_LEGEND = ['90–100', '70–89', '30–69', '10–29', '0–9'];

export function setUpPlayerTile(host) {
  const scrim = $('tile-scrim');
  // Every header gets an "i" button except Season, which needs no explanation: the table is built and measured from this glossary.
  const headerGlossary = { entries: { ...host.glossary.entries, [SEASON_KEY]: undefined } };
  // Over its table the tile shows the ball-screen role banners only ("1-Year RAPM Measures" has never been drawn on the tile).
  const roleBannerTitles = indexRoleBannerTitles(host.glossary);
  let openId = null;       // EntityId (as text) of the tile on screen, null while closed
  let status = 'closed';   // closed | loading | ready | not-found | error
  let player = null;       // the player file, once loaded
  let type = 'rs';
  let bestXWindow = null;  // the window of the Best X row the card was opened from (see above), or null
  let seasonsInView = null;   // the seasons of the table the card was opened from (one, or Multi's ticked ones), or null (Best X, search, link)
  let requestedSeason = null; // the season of a ?standouts= or ?fingerprint= link, or null
  let opensTurned = false; // the link that opened the card asks for the back: it is turned over once the player has loaded
  let onStandouts = false; // the star tab is the one shown
  let chosenSeason = null; // the Standouts season, once the player file has loaded
  let kickerFacts = { position: null, team: null, age: null };   // what the kicker shows besides its first words (see renderKicker)
  let tab = null;
  let sort = null;         // { key, direction }, or null = newest season first and no chart
  let trigger = null;      // the name link that opened the tile, to give focus back to
  let nameFromTable = null;   // that link's text, shown while the player file loads
  let pageTitle = '';
  let chartTicket = 0;     // a chart still loading is dropped when a newer one was asked for
  let drawnChartLayout = null;
  let tableView = null;    // what the table on screen was drawn from, to fit its columns again after a resize
  let chartDrawn = null;   // what the chart on screen was drawn from, for the picture of the card (see shotSource), or null
  const resultTimers = new Map();   // button -> the timer that ends its "done" or "failed" state
  // The tab row: the star tab (Standouts) first, then the manifest's tabs. The star is drawn instead of a name.
  const cardTabs = [{ name: VIEW_NAME, icon: STAR_SVG }, ...host.manifest.tabs];

  // ---------- opening and closing ----------
  // The card's own parameters are replaced, never carried over: a page opened on a Standouts link must not hand its ?standouts= to the next card.
  function urlWithPlayer(id) {
    const url = new URL(location.href);
    for (const name of [STANDOUTS_PARAM, FINGERPRINT_PARAM, TYPE_PARAM]) url.searchParams.delete(name);
    if (id === null) url.searchParams.delete(PLAYER_PARAM); else url.searchParams.set(PLAYER_PARAM, id);
    return `${url.pathname}${url.search}${url.hash}`;
  }

  // `linkElement` is what had focus before, to give it back on close; its text (a name in the table) is shown while the file loads, so an icon
  // button gives none. `options`: `windowToMark` (a Best X row's window), `seasonsInView` (the seasons of the table it was opened from, for
  // the Standouts season) and `startTab` (the tab to open on instead of the stats page's own: the player search always opens on Impact).
  function open(entityId, linkElement, options = {}) {
    trigger = linkElement;
    // The start tab is kept in the entry so that Back then Forward reopens the card on it, not on the table's tab of that moment.
    history.pushState({ tile: true, startTab: options.startTab ?? null }, '', urlWithPlayer(entityId));
    show(String(entityId), linkElement?.textContent || null, options);
  }

  // Closing goes back one history step when this page added the tile's entry; a page that was opened on a ?player= link has
  // no earlier entry of its own, so the parameter is removed in place.
  function close() {
    if (openId === null) return;
    hide();
    if (history.state?.tile) history.back(); else history.replaceState(history.state, '', urlWithPlayer(null));
  }

  // Makes the screen match the address: tile open for ?player=<id>, closed without it (Back, Forward, a pasted link).
  function showFromUrl() {
    const params = new URLSearchParams(location.search);
    const id = params.get(PLAYER_PARAM);
    if (id === null) { hide(); return; }
    const fingerprintSeason = params.get(FINGERPRINT_PARAM);
    const season = fingerprintSeason ?? params.get(STANDOUTS_PARAM);
    const standoutsLink = season === null ? null : { season, type: params.get(TYPE_PARAM) === 'po' ? 'po' : 'rs', turned: fingerprintSeason !== null };
    show(id, null, { startTab: history.state?.startTab ?? null, standoutsLink });
  }

  // `name` is the player's name when the card is opened from the table, so the loading panel can use it; a link has only the id.
  // `options` are those of open(), and `standoutsLink` ({ season, type, turned }) for an address with ?standouts= or ?fingerprint=.
  function show(id, name = null, { windowToMark = null, seasonsInView: seasonsOfTable = null, startTab = null, standoutsLink = null } = {}) {
    if (id === openId) return;
    const wasClosed = openId === null;
    openId = id;
    nameFromTable = name;
    bestXWindow = windowToMark;
    seasonsInView = seasonsOfTable;
    back.reset();
    opensTurned = standoutsLink?.turned ?? false;
    // A card that replaces an open one (Back or Forward to another ?player=) starts as fresh as one that opens on a closed page.
    type = standoutsLink?.type ?? host.type();
    tab = startTab ?? host.tab();
    onStandouts = standoutsLink !== null;
    requestedSeason = standoutsLink?.season ?? null;
    sort = null;
    closePicker();   // one left open on the card this replaces would stay open over the new one
    if (wasClosed) {
      pageTitle = document.title;
      setBackgroundInert(true);
    }
    scrim.hidden = false;
    const loading = loadOpenPlayer();
    // Focus starts on the tile itself, just before its header, so Tab reaches Copy link, then Close, then the tabs.
    if (wasClosed) $('tile').focus();
    return loading;
  }

  // Loads the player file of the tile on screen. Also what Retry runs after a failed load.
  async function loadOpenPlayer() {
    const id = openId;
    player = null;
    status = 'loading';
    chartTicket++;   // a chart still loading belongs to the previous player
    render();

    let loaded = null;
    let loadFailed = false;
    try {
      loaded = await loadPlayer(id);
    } catch (error) {
      loadFailed = true;
    }
    if (id !== openId) return;   // closed or replaced while the file loaded
    player = loaded;
    status = loadFailed ? 'error' : player ? 'ready' : 'not-found';
    if (player && !player[type]) type = type === 'rs' ? 'po' : 'rs';   // a link opens on the season type the player has
    if (player) chosenSeason = initialStandoutsSeason();
    render();
    if (status === 'ready' && opensTurned) back.turn(true, { animate: false });
    opensTurned = false;
  }

  // The Standouts season a card starts on: the one a ?standouts= link names if the player has it, otherwise by the rules of defaultSeason
  // (standouts-season.js), from the seasons of the table the card was opened from, or the Best X window's counted seasons.
  function initialStandoutsSeason() {
    const block = player[type];
    if (block.seasons.includes(requestedSeason)) return requestedSeason;
    return defaultSeason(block, type, host.manifest, bestXWindow?.seasons ?? seasonsInView);
  }

  // Switching the season type keeps the chosen season when the player has it in the new type; otherwise the plain rule applies.
  function setType(newType) {
    type = newType;
    const block = player[type];
    if (block && !block.seasons.includes(chosenSeason)) chosenSeason = defaultSeason(block, type, host.manifest, null);
  }

  function hide() {
    if (openId === null) return;
    openId = null;
    bestXWindow = null;
    player = null;
    status = 'closed';
    chartTicket++;
    drawnChartLayout = null;
    scrim.hidden = true;
    back.reset();   // the next card opens face up
    setBackgroundInert(false);
    closePicker();
    tooltip.hide();
    document.title = pageTitle;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    trigger = null;
  }

  // The stats page stays where it is but cannot be reached by keyboard or screen reader while the tile is open.
  function setBackgroundInert(on) {
    for (const element of document.body.children) {
      if (element !== scrim) element.inert = on;
    }
  }

  // The Best X window to mark: only while the card shows the season type the window was found in, and never on the Standouts view.
  const markedWindow = () => (!onStandouts && bestXWindow?.type === type ? bestXWindow : null);

  // ---------- header block ----------
  // Rows of both season types, newest first; within a season the playoffs row counts as the later one.
  function rowsNewestFirst() {
    const rows = ['rs', 'po'].flatMap((seasonType) => (player[seasonType]?.seasons ?? []).map((season, index) => ({ seasonType, season, index })));
    return rows.sort((a, b) => b.season.localeCompare(a.season) || (a.seasonType === 'po' ? -1 : 1));
  }

  // The photo starts loading together with the player file (the id is known from the address), so the slot is there from
  // the first frame. A player that does not exist, or whose file failed, gets no photo.
  function renderHeadshot() {
    if (status === 'loading' || status === 'ready') showHeadshot($('tile'), openId); else removeHeadshot($('tile'));
  }

  // "PLAYER CARD · PF · LAST TEAM PHI · AGE 42" (the capitals come from the stylesheet). A part the player has no value for is left
  // out, never printed blank. The age is shown only for a player in the current season: for anyone else it would be a past age.
  // "Last team" is spelled out on wide screens and dropped on phones (.kicker-long).
  // Marking a Best X window, the kicker is only its name ("BEST 6 SEASONS · ’16–’22"), with a copy of a marked row in front of it
  // that tells what the tinted rows are. The facts are kept so the kicker can be written again when the card changes season type,
  // which changes whether the window is marked.
  function renderKicker(position, team, age) {
    kickerFacts = { position, team, age };
    const marked = markedWindow();
    $('tile-kicker').classList.toggle('has-window', Boolean(marked));
    if (marked) {
      $('tile-kicker').innerHTML = `<i class="window-swatch" aria-hidden="true"></i><span>${windowKickerHtml(marked.x, marked.seasons)}</span>`;
      return;
    }
    const parts = ['Player card'];
    if (position) parts.push(escapeHtml(position));
    if (team) parts.push(`<span class="kicker-long">Last team </span>${escapeHtml(team)}`);
    if (age !== null) parts.push(`Age ${escapeHtml(age)}`);
    $('tile-kicker').innerHTML = parts.join(' · ');
  }

  // "24 regular seasons and 19 playoff runs, 2003-04 to 2026-27." The counts are the seasons in the site's data. With no playoff
  // run the second part reads "no playoff runs"; a player with no regular season above the minutes floor gets only the playoff part.
  function deckText(regularSeasons, playoffRuns, firstSeason, lastSeason) {
    const counted = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
    const playoffs = playoffRuns === 0 ? 'no playoff runs' : counted(playoffRuns, 'playoff run');
    const joiner = playoffRuns === 0 ? ', ' : ' and ';
    const counts = regularSeasons === 0 ? playoffs : `${counted(regularSeasons, 'regular season')}${joiner}${playoffs}`;
    const span = firstSeason === lastSeason ? firstSeason : `${firstSeason} to ${lastSeason}`;
    return `${counts}, ${span}.`;
  }

  function renderHeader() {
    const message = { loading: 'Loading…', 'not-found': 'Player not found', error: 'Could not load this player' }[status];
    $('tile-name').textContent = message ?? '';
    renderKicker(null, null, null);
    $('tile-deck').textContent = '';
    for (const button of [$('tile-copy'), $('tile-shot')]) button.disabled = status !== 'ready';   // a card that is loading or failed has nothing to copy or save
    if (status !== 'ready') return;

    const rows = rowsNewestFirst();
    const latest = (key) => {
      const row = rows.find(({ seasonType, index }) => player[seasonType].cols[key][index] !== null);
      return row ? player[row.seasonType].cols[key][row.index] : null;
    };
    const currentSeasonRow = rows.find(({ seasonType, season }) => season === host.manifest.in_progress[seasonType]);
    const ageNow = currentSeasonRow ? player[currentSeasonRow.seasonType].cols.Age[currentSeasonRow.index] : null;
    const seasonCount = (seasonType) => player[seasonType]?.seasons.length ?? 0;
    $('tile-name').textContent = latest('Player');
    renderKicker(latest('Pos'), latest('Team'), ageNow);
    $('tile-deck').textContent = deckText(seasonCount('rs'), seasonCount('po'), rows[rows.length - 1].season, rows[0].season);
    document.title = `${$('tile-name').textContent} – Atlantic Hoops`;
  }

  // ---------- controls ----------
  function renderControls() {
    updateTabs($('tile-tabs'), $('tile-tab-select'), cardTabs, onStandouts ? VIEW_NAME : tab, NO_EMPTY_COLUMNS);
    $('tile').classList.toggle('so-on', onStandouts);
    $('so-phone').setAttribute('aria-pressed', String(onStandouts));
    renderCamera();
    for (const button of scrim.querySelectorAll('[data-tile-type]')) button.setAttribute('aria-pressed', String(button.dataset.tileType === type));
    for (const button of scrim.querySelectorAll('[data-tile-mode]')) button.setAttribute('aria-pressed', String(button.dataset.tileMode === host.rankMode()));
    renderPicker();
    const labels = host.rankMode() === 'percentile' ? PERCENTILE_LEGEND : RANK_LEGEND;
    $('tile-legend').innerHTML = `<span>${host.rankMode() === 'percentile' ? 'Percentile' : 'Rank'} among all players that season:</span>` +
      labels.map((label, index) => `<span class="rank r${index + 1}">${label}</span>`).join('');
  }

  // The Save image button is greyed out on the Standouts view (it has no picture yet). aria-disabled, not disabled, keeps its title readable.
  function renderCamera() {
    if (onStandouts) $('tile-shot').setAttribute('aria-disabled', 'true'); else $('tile-shot').removeAttribute('aria-disabled');
    $('tile-shot').title = onStandouts ? NO_PICTURE_TITLE : SAVE_IMAGE_TITLE;
  }

  // The address of the Standouts view (the front), or of the Fingerprint (the back): the card's own parameters plus the season, and the
  // season type if it is the playoffs.
  function standoutsParams(onBack) {
    const params = new URLSearchParams({ [onBack ? FINGERPRINT_PARAM : STANDOUTS_PARAM]: chosenSeason });
    if (type === 'po') params.set(TYPE_PARAM, 'po');
    return params;
  }

  // The stamp bar at the bottom of the card, so a screenshot of it carries its own context and link: the address as segments (the player, then
  // the view's own parameters) and the words after it as parts. Each face has its own stamp bar; `onBack` says which one this is for.
  function stampOfView(onBack) {
    const dataDate = host.manifest.data_date ?? host.manifest.exported_at;   // see main.js: an older cached manifest has no data date
    const playerName = $('tile-name').textContent;
    const typeName = SEASON_TYPE_NAME[type];
    const viewParams = onStandouts ? [...standoutsParams(onBack)].map(([name, value]) => `&${name}=${value}`) : [];
    const path = [`/?player=${openId}`, ...viewParams];
    if (!onStandouts) return { path, state: playerStampText({ playerName, tabName: tab, typeName, percentile: host.rankMode() === 'percentile', dataDate }) };
    const viewName = onBack ? FINGERPRINT_VIEW_NAME : VIEW_NAME;
    return { path, state: standoutsStampText({ playerName, viewName, seasonLabel: chosenSeason, typeName, dataDate }) };
  }

  // It shows only for a player that has loaded.
  function renderStamp() {
    $('tile-stamp').hidden = status !== 'ready';
    if (status !== 'ready') return;
    const stamp = stampOfView(false);
    fillStampPath($('tile-stamp-id'), stamp.path);
    fillStampState($('tile-stamp-state'), stamp.state);
  }

  // What the back shows now (fingerprint-back.js asks whenever it draws).
  function backState() {
    return {
      name: $('tile-name').textContent,
      kickerHtml: $('tile-kicker').innerHTML,
      type,
      season: chosenSeason,
      block: player[type],
      noSeasonsHtml: noSeasonsHtml(),
      stamp: stampOfView(true),
    };
  }

  function renderPicker() {
    const tabDefinition = findTab(host.manifest, tab);
    $('tile-picker-body').innerHTML = pickerHtml(tabDefinition, host.picksOf(tab), host.infoColumns, host.infoPicksOf(tab), NO_EMPTY_COLUMNS, host.columnsByKey, NO_GROUP_TITLES);
    $('tile-picker-btn').textContent = pickerLabel(tabDefinition, host.picksOf(tab), NO_EMPTY_COLUMNS);
  }

  function setPickerOpen(isOpen) {
    $('tile-picker').hidden = !isOpen;
    $('tile-picker-btn').setAttribute('aria-expanded', String(isOpen));
    fitPickerToTile();
  }

  // The tile clips what sticks out of it, so the open picker may be no taller than the room left under the Columns button, down to the
  // stamp bar (it scrolls inside if its list is longer). On a phone the picker is a bottom sheet with its own limit in player-tile.css.
  function fitPickerToTile() {
    const picker = $('tile-picker');
    picker.style.maxHeight = '';
    if (picker.hidden || host.isPhone()) return;
    const roomBelowButton = $('tile-main').getBoundingClientRect().bottom - $('tile-picker-btn').getBoundingClientRect().bottom - PICKER_GAP_PX - PICKER_BOTTOM_MARGIN_PX;
    picker.style.maxHeight = `${Math.max(PICKER_MIN_HEIGHT_PX, Math.floor(roomBelowButton))}px`;
  }

  const closePicker = () => setPickerOpen(false);

  // What the table and the Standouts view say for a season type the player has no season in.
  const noSeasonsHtml = () => `<h3>No ${SEASON_TYPE_NAME[type]} seasons</h3><div>${escapeHtml($('tile-name').textContent)} has no ${SEASON_TYPE_NAME[type]} season above the minutes floor.</div>`;

  // ---------- standouts ----------
  function renderStandouts() {
    tooltip.hide();   // the view is drawn again: a tooltip may point at an "i" that is gone
    setShortHeader(isShortWindow());
    const block = player[type];
    if (block) standoutsView.render({ block, type, season: chosenSeason }); else standoutsView.renderMessage(noSeasonsHtml());
  }

  // A link of the Standouts view or of the back to a tab. A line of Best or Worst, or a name on the back, names a stat (`key`): the tab opens
  // sorted by it, so the stat's box chart shows at once, and a column the visitor hid with Columns is ticked again (the choice is shared
  // with the stats table). A tab label on the back names no stat and only opens the tab. On the back the card turns face up first.
  async function openTab(tabName, key) {
    if (back.isTurned()) await back.turn(false);
    if (key !== null) {
      const picks = host.picksOf(tabName);
      if (!picks.has(key)) {
        picks.add(key);
        host.picksChanged();
      }
      sort = { key, direction: naturalSortDirection(host.columnsByKey.get(key)) };
    }
    onStandouts = false;
    tab = tabName;
    refresh();
    // The link that was clicked is gone with the view.
    if (key !== null) $('tile-table-wrap').focus({ preventScroll: true }); else $('tile-tabs').querySelector('[aria-selected="true"]').focus({ preventScroll: true });
  }

  // ---------- table ----------
  function renderTable() {
    const block = player[type];
    const seasonCount = block?.seasons.length ?? 0;
    tooltip.hide();   // the table is drawn again: a tooltip may point at a header that is gone
    $('tile-meta').hidden = seasonCount === 0;
    $('tile-empty').hidden = seasonCount > 0;
    $('tile-table-wrap').hidden = seasonCount === 0;
    $('tile-note').hidden = true;
    if (seasonCount === 0) {
      $('tile-empty').innerHTML = noSeasonsHtml();
      return;
    }

    // Season first (frozen), then the player-info columns and the tab's columns the visitor picked.
    const infoPicks = host.infoPicksOf(tab);
    const statPicks = host.picksOf(tab);
    const infoKeys = host.infoColumns.map((column) => column.key).filter((key) => infoPicks.has(key));
    const statKeys = findTab(host.manifest, tab).columns.map((column) => column.key).filter((key) => statPicks.has(key));
    const columns = [SEASON_KEY, ...infoKeys, ...statKeys].map((key) => host.columnsByKey.get(key));
    if (sort && !columns.some((column) => column.key === sort.key)) sort = null;   // the sorted column was unticked
    // Without a sort the seasons come newest first, which is the Season column's order.
    $('tile-count').textContent = `Sorted by ${columnLabel(host.columnsByKey.get(sort?.key ?? SEASON_KEY))}. Ranks compare the player with everyone above the minutes floor that season.`;
    const hasAnyValue = statKeys.some((key) => block.cols[key].some((value) => value !== null));
    $('tile-note').textContent = NO_VALUES_NOTICE;
    $('tile-note').hidden = hasAnyValue || statKeys.length === 0;

    const seasonsAsRows = block.seasons.map((unused, index) => index);   // already newest first
    const rows = sort ? sortRows(seasonsAsRows, block, host.columnsByKey.get(sort.key), sort.direction) : seasonsAsRows;
    const marked = markedWindow();
    tableView = {
      columns, infoKeys: new Set(infoKeys), season: block, rows, sort, rankMode: host.rankMode(), rankDigits: cardRankDigits(columns, block, rows, host.rankMode()),
      inProgressSeason: host.manifest.in_progress[type], bannerTitles: roleBannerTitles, glossary: headerGlossary,
      windowSeasons: marked ? new Set(marked.seasons) : null,
    };
    $('tile-grid').innerHTML = playerTableHtml(tableView);
    fitTable();
  }

  // Column widths and spacing by the stats table's rule (measure.js): the columns that fit are spread over the box; when even the tightest
  // spacing does not fit, the box scrolls sideways and its right edge fades. A phone keeps the stylesheet's spacing and automatic widths.
  function fitColumns() {
    if (host.isPhone()) $('tile-grid').removeAttribute('style'); else fitCardTable($('tile-grid'), $('tile-table-wrap'), tableView);
  }

  // The columns first, then the table's height: wrapped headers change it.
  function fitTable() {
    if (status !== 'ready' || onStandouts || $('tile-table-wrap').hidden) return;   // before a card has loaded, or under the Standouts view, there is no table to measure
    fitColumns();
    capTableForChart();
  }

  // On a computer with the chart open the table is only as tall as its header and its first few seasons, so the chart gets the rest of
  // the card. Its frame needs those rows plus what surrounds them: its border and, in a narrow window, the horizontal scrollbar
  // (offsetHeight minus clientHeight; a vertical scrollbar does not count). Without the chart, and on a phone, the stylesheet's
  // heights apply.
  function capTableForChart() {
    const frame = $('tile-table-wrap');
    if (host.isPhone() || !chartColumn()) { frame.style.removeProperty('--table-max-height'); return; }
    const rows = $('tile-grid').tBodies[0].rows;
    const lastShownRow = rows[Math.min(rows.length, CHART_TABLE_SEASONS) - 1];
    const rowsHeight = lastShownRow.offsetTop + lastShownRow.offsetHeight;   // from the top of the table, so the header is included
    frame.style.setProperty('--table-max-height', `${rowsHeight + frame.offsetHeight - frame.clientHeight}px`);
  }

  // ---------- chart ----------
  function boxAt(boxes, index) {
    if (boxes.n[index] === 0) return null;   // nobody has a value that season
    const { q1, med, q3, lo, hi, out } = boxes;
    return { q1: q1[index], med: med[index], q3: q3[index], lo: lo[index], hi: hi[index], out: out[index] };
  }

  // One entry per season from the player's first to last season of this type, oldest first. Seasons in between with no
  // row of his (below the minutes floor) keep the league box and get no marker.
  function chartEntries(column, boxes) {
    const block = player[type];
    const marked = markedWindow();
    const windowPartOf = (season) => {
      if (marked?.seasons.includes(season)) return 'counted';
      return marked?.skipped.includes(season) ? 'skipped' : null;
    };
    const seasons = host.manifest.seasons[type];   // newest first
    const newest = seasons.indexOf(block.seasons[0]);
    const oldest = seasons.indexOf(block.seasons[block.seasons.length - 1]);
    return seasons.slice(newest, oldest + 1).reverse().map((season) => {
      const boxIndex = boxes.seasons.indexOf(season);
      const rowIndex = block.seasons.indexOf(season);
      const value = rowIndex >= 0 ? block.cols[column.key][rowIndex] : null;
      const ranking = value === null ? null : playerCellRanking(block, column.key, rowIndex, host.rankMode());
      return {
        season,
        live: season === host.manifest.in_progress[type],
        box: boxAt(boxes, boxIndex),
        hasRow: rowIndex >= 0,
        windowPart: windowPartOf(season),
        marker: value === null ? null : { value, rank: ranking?.rank ?? null, percentile: ranking?.percentile ?? null, number: ranking?.number ?? null, step: ranking?.step ?? null },
      };
    });
  }

  // The chart shows for a sorted numeric column; sorting Season, Team or Pos leaves it hidden.
  function chartColumn() {
    const column = sort ? host.columnsByKey.get(sort.key) : null;
    return player[type] && column && column.format !== 'text' ? column : null;
  }

  async function renderChart() {
    const ticket = ++chartTicket;
    const column = chartColumn();
    chartDrawn = null;
    $('tile-chart').hidden = !column;
    $('tile-body').classList.toggle('has-chart', column !== null);
    if (!column) {
      $('tile-chart').innerHTML = '';
      drawnChartLayout = null;
      setShortHeader(isShortWindow());
      return;
    }
    const subtitle = chartSubtitle({ playerName: $('tile-name').textContent, column, glossaryEntry: host.glossary.entries[column.key], mode: host.rankMode(), phone: host.isPhone() });
    $('tile-chart').innerHTML = chartSectionHtml(column, subtitle, '<button type="button" class="btn c-hide" data-hide-chart>Hide chart</button>');

    let boxes;
    try {
      boxes = await loadBoxes(type, column.key);
    } catch (error) {
      if (ticket === chartTicket) $('tile-plot').innerHTML = '<div class="panel-msg"><h3>Could not load the chart</h3><div>Try again in a moment.</div></div>';
      return;
    }
    if (ticket !== chartTicket) return;

    const entries = chartEntries(column, boxes);
    const phone = host.isPhone();
    const withoutLeagueData = entries.filter((entry) => entry.box === null).length;
    // The key goes in before the drawing: its height is part of what the chart's room is measured against.
    const keyHtml = chartKeyHtml({
      noRank: column.rank === 'none',
      noLeagueSeasons: withoutLeagueData > 0 ? { count: withoutLeagueData, of: entries.length } : null,
    });
    $('tile-key').innerHTML = keyHtml;
    const marked = markedWindow();
    const bracketLabel = marked ? windowBracketLabels(marked.x, marked.seasons) : null;
    const drawn = phone ? drawBoxChart($('tile-plot'), entries, column, { mode: host.rankMode(), phone, bracketLabel }) : drawChartInRoom(entries, column, bracketLabel);
    drawnChartLayout = chartLayout(phone);
    if (!drawn) {
      $('tile-plot').innerHTML = `<div class="panel-msg"><h3>No league data for this column</h3><div>None of ${escapeHtml($('tile-name').textContent)}'s ${SEASON_TYPE_NAME[type]} seasons has data for ${escapeHtml(columnLabel(column))}.</div></div>`;
      $('tile-key').hidden = true;
      return;
    }
    chartDrawn = { column, entries, keyHtml, bracketLabel };
    fitTable();   // the chart can make the body scroll, and its scrollbar takes width from the table's columns
  }

  // Draws the standing boxes as tall as the card body allows: what is left under the table, the title and the subtitle, and above the
  // key. Never under MIN_CHART_HEIGHT; when the room is smaller the body scrolls. Where the room is under COMFORTABLE_CHART_HEIGHT the
  // header gives up height first, by changing to its short form. A Best X bracket's band sits on top of those heights: the room left for
  // the boxes is the body's room less the band.
  function drawChartInRoom(entries, column, bracketLabel) {
    const draw = (height) => drawBoxChart($('tile-plot'), entries, column, { mode: host.rankMode(), phone: false, height, bracketLabel });
    const bandHeight = bracketLabel ? BRACKET_BAND : 0;
    const roomForBoxes = () => roomForChart(MIN_CHART_HEIGHT + bandHeight) - bandHeight;
    setShortHeader(isShortWindow());
    if (!draw(MIN_CHART_HEIGHT)) return false;   // a first drawing at the floor shows how much of the body the rest of the card uses
    if (roomForBoxes() < COMFORTABLE_CHART_HEIGHT) setShortHeader(true);
    draw(Math.max(MIN_CHART_HEIGHT, roomForBoxes()));
    return true;
  }

  // How tall the chart's drawing could be: the body's height minus everything in the body that is not the drawing. `drawnHeight` is
  // the drawing's height now. The scroll hint and sideways scrollbar under the boxes count as "not the drawing".
  function roomForChart(drawnHeight) {
    const body = $('tile-body');
    const contentHeight = $('tile-chart').getBoundingClientRect().bottom - body.getBoundingClientRect().top + body.scrollTop +
      parseFloat(getComputedStyle(body).paddingBottom);
    return Math.floor(body.clientHeight - (contentHeight - drawnHeight));
  }

  const isShortWindow = () => window.innerHeight <= SHORT_WINDOW_HEIGHT_PX;
  const setShortHeader = (isShort) => $('tile').classList.toggle(SHORT_HEADER_CLASS, isShort);

  // What the drawing depends on: its width, and on wide screens the window height too. A resize that changes neither keeps the chart.
  function chartLayout(phone) {
    return phone ? `rows ${$('tile-chart').clientWidth}` : `columns ${$('tile-chart').clientWidth} ${window.innerHeight}`;
  }

  function redrawChartIfLayoutChanged() {
    if (status === 'ready' && drawnChartLayout !== null && chartLayout(host.isPhone()) !== drawnChartLayout) return renderChart();
  }

  // ---------- rendering ----------
  // The panel that stands in for the table until the player has loaded, or when it cannot be shown. The name is known while loading only
  // when the card was opened from a name in the table.
  function statePanelHtml() {
    const name = nameFromTable ?? 'this player';
    return {
      loading: `<h3>Loading ${escapeHtml(name)}…</h3><div>The header is already here; the seasons table follows.</div>`,
      'not-found': '<h3>Player not found</h3><div>There is no player with this id. Close this and pick a player from the table.</div>',
      error: '<h3>Could not load this player</h3><div>Check your connection and try again.</div><button type="button" class="btn" data-retry>Retry</button>',
    }[status] ?? '';
  }

  function render() {
    setShortHeader(isShortWindow());   // a chart that needs the room may change this once the card has loaded (see drawChartInRoom)
    renderHeadshot();
    renderHeader();
    const ready = status === 'ready';
    $('tile-main').hidden = !ready;
    $('tile-state').hidden = ready;
    $('tile-state').classList.toggle('is-error', status === 'error');
    $('tile-state').setAttribute('aria-busy', String(status === 'loading'));
    $('tile-state').innerHTML = statePanelHtml();
    if (ready) refresh(); else renderStamp();
  }

  // Everything below the header, after any choice in the tile.
  function refresh() {
    renderKicker(kickerFacts.position, kickerFacts.team, kickerFacts.age);
    renderControls();
    renderStamp();
    if (onStandouts) {   // the table and the box chart are hidden then, so they are not drawn
      renderStandouts();
      back.draw();   // a turned card shows the same season and type on its back
      return;
    }
    renderTable();
    // The chart is drawn after its data arrives, and drawing it can change the header's size (see drawChartInRoom), so the picker is
    // fitted once that has happened. This also covers the toolbar wrapping differently after a choice, which moves the Columns button.
    renderChart().then(fitPickerToTile);
  }

  // ---------- events ----------
  function sortBy(key) {
    const sameColumn = sort?.key === key;
    const flipped = sort?.direction === 'asc' ? 'desc' : 'asc';
    sort = { key, direction: sameColumn ? flipped : naturalSortDirection(host.columnsByKey.get(key)) };
    refresh();
  }

  // A tool button shows its answer for a moment: its icon turns into a check or a cross, and the hidden status line says it for screen readers.
  function showResult(button, succeeded, message) {
    const status = back.isTurned() ? back.toolStatus() : $('tile-tool-status');
    button.dataset.state = succeeded ? 'ok' : 'fail';
    status.textContent = message;
    clearTimeout(resultTimers.get(button));
    resultTimers.set(button, setTimeout(() => { delete button.dataset.state; status.textContent = ''; }, RESULT_SHOWN_MS));
  }

  // The address of the view on screen: the page's own, with the card's Standouts or Fingerprint parameters only while one of them is shown
  // (a page opened on such a link keeps them in the address bar after the visitor moves on to a data tab).
  function linkToCopy() {
    const url = new URL(location.href);
    for (const name of [STANDOUTS_PARAM, FINGERPRINT_PARAM, TYPE_PARAM]) url.searchParams.delete(name);
    if (onStandouts) for (const [name, value] of standoutsParams(back.isTurned())) url.searchParams.set(name, value);
    return url.href;
  }

  // `button` is the link button of the face that was clicked: each face has one.
  async function copyLink(button) {
    try {
      await navigator.clipboard.writeText(linkToCopy());   // not available on a page without a secure connection
      showResult(button, true, 'Link copied');
    } catch (error) {
      showResult(button, false, 'Could not copy link');
    }
  }

  // The seasons in view in the table's scroll area, as the season indices of tableView.rows: the rows at least half inside the box, below
  // the header row that stays at its top.
  function rowsInView() {
    const wrap = $('tile-table-wrap');
    const box = wrap.getBoundingClientRect();
    const top = $('tile-grid').tHead.getBoundingClientRect().bottom;
    const bottom = box.top + wrap.clientTop + wrap.clientHeight;
    return tableView.rows.filter((unused, position) => {
      const row = $('tile-grid').tBodies[0].rows[position].getBoundingClientRect();
      return Math.min(row.bottom, bottom) - Math.max(row.top, top) >= row.height / 2;
    });
  }

  // What card-shot.js makes the picture from: the card's markup, and the data to draw its table and chart again at the wide layout. With the
  // chart open the table shows the rows in view; without it, every season.
  function shotSource() {
    const chart = chartDrawn && {
      ...chartDrawn,
      subtitle: chartSubtitle({ playerName: $('tile-name').textContent, column: chartDrawn.column, glossaryEntry: host.glossary.entries[chartDrawn.column.key], mode: host.rankMode(), phone: false }),
    };
    // A season type with no seasons has no table to draw (tableView may be stale or null then); the picture then shows the card's empty message.
    return { card: $('tile'), tableView, shownRows: chartColumn() ? rowsInView() : tableView?.rows, chart, rankMode: host.rankMode() };
  }

  // "naz-reid-play-types-rs.png": the player, the category and the season type.
  function shotFileName() {
    const slug = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `${slug($('tile-name').textContent)}-${slug(tab)}-${type}.png`;
  }

  // Ignores a click while the picture is being made. The camera shows a turning arc meanwhile.
  async function saveImage() {
    const button = $('tile-shot');
    if (button.dataset.state === 'busy') return;
    clearTimeout(resultTimers.get(button));
    button.dataset.state = 'busy';
    try {
      await saveCardImage(shotSource(), shotFileName());
      showResult(button, true, 'Image saved');
    } catch (error) {
      showResult(button, false, 'Could not save the image');
    }
  }

  // `name` is a data tab's, or the Standouts view's.
  function selectTab(name) {
    if (name === VIEW_NAME) {
      onStandouts = true;
    } else if (findTab(host.manifest, name)) {
      onStandouts = false;
      tab = name;
    } else {
      return;
    }
    refresh();
  }

  function onClick(event) {
    const target = event.target;
    // A phone's Columns sheet dims the card behind it, so it acts like a dialog: a tap anywhere outside it only closes it.
    if (host.isPhone() && !$('tile-picker').hidden && !target.closest('#tile-picker')) return closePicker();
    const tool = target.closest('[data-card-act]');   // the tool buttons of either face
    if (target === scrim || tool?.dataset.cardAct === 'close') return close();
    if (tool?.dataset.cardAct === 'copy') return copyLink(tool);
    if (tool?.dataset.cardAct === 'shot') { if (!onStandouts) saveImage(); return; }   // greyed out on the Standouts view and on the back
    if (target.closest('[data-turn-card]')) return back.turn(!back.isTurned());
    if (target.closest('#tile-picker-btn')) return setPickerOpen($('tile-picker').hidden);
    if (!target.closest('#tile-picker')) closePicker();

    const tabButton = target.closest('[data-tab]');
    const typeButton = target.closest('[data-tile-type]');
    const modeButton = target.closest('[data-tile-mode]');
    const headerCell = target.closest('thead th[data-key]');
    const pickAction = target.closest('[data-pick-action]');
    const tabLink = target.closest('[data-so-tab]');
    const tabLabel = target.closest('[data-fp-tab]');
    if (tabButton) selectTab(tabButton.dataset.tab);
    else if (tabLink) openTab(tabLink.dataset.soTab, tabLink.dataset.soKey);
    else if (tabLabel) openTab(tabLabel.dataset.fpTab, null);
    else if (typeButton) { setType(typeButton.dataset.tileType); refresh(); }
    else if (modeButton) { host.setRankMode(modeButton.dataset.tileMode); refresh(); }   // one choice for the stats page and the tile
    else if (headerCell && !target.closest('.info')) sortBy(headerCell.dataset.key);   // anywhere in the header cell sorts, except on its "i" button
    else if (target.closest('[data-hide-chart]')) { sort = null; refresh(); }
    else if (target.closest('[data-retry]')) { $('tile').focus(); loadOpenPlayer(); }   // the Retry button is replaced by the loading panel, so focus moves to the card
    else if (pickAction) { host.pickColumns(pickAction.dataset.pickAction, tab); refresh(); }
  }

  function onChange(event) {
    const infoKey = event.target.dataset.infoPick;
    const key = infoKey ?? event.target.dataset.pick;
    if (key !== undefined) {
      const picks = infoKey ? host.infoPicksOf(tab) : host.picksOf(tab);
      if (event.target.checked) picks.add(key); else picks.delete(key);
      host.picksChanged();
      refresh();
    } else if (event.target.id === 'tile-tab-select') {
      selectTab(event.target.value);
    } else if (event.target.dataset.cardSeason !== undefined) {   // the Season select of either face
      chosenSeason = event.target.value;
      refresh();
    }
  }

  // Runs before the tooltip's own Escape handler (capture phase, see below): while a tooltip is open the key closes only the tooltip.
  // On the back the first Escape turns the card face up; the next one closes it.
  function onKeydown(event) {
    if (openId === null || event.key !== 'Escape' || !$('tile-tip').hidden) return;
    event.preventDefault();
    if (back.isTurned()) { back.turn(false); return; }
    if ($('tile-picker').hidden) { close(); return; }
    closePicker();
    $('tile-picker-btn').focus();
  }

  buildTabs($('tile-tabs'), $('tile-tab-select'), cardTabs, 'tile-tab');
  wireTabKeys($('tile-tabs'), cardTabs, () => (onStandouts ? VIEW_NAME : tab), selectTab);
  $('so-phone').innerHTML = STAR_SVG;
  const standoutsView = setUpStandoutsView({ manifest: host.manifest, columnsByKey: host.columnsByKey, isPhone: host.isPhone });
  const back = setUpFingerprintBack({ manifest: host.manifest, isPhone: host.isPhone, current: backState });
  // The card's own tooltip element sits inside the scrim, above the card; the stats page's one is behind the scrim and inert while the card is open.
  // It serves the "i" buttons of the table's headers and of the Standouts view, so it listens on the whole card.
  const tooltip = setUpTooltip($('tile-tip'), $('tile'), host.describeColumn);
  $('tile-table-wrap').addEventListener('scroll', tooltip.hide);
  markWhileHiddenOnRight($('tile-table-wrap'), $('tile-table-wrap'), 'has-more-columns', [$('tile-grid')]);   // the box fades at its right edge while columns are out of sight
  scrim.addEventListener('click', onClick);
  scrim.addEventListener('change', onChange);
  document.addEventListener('keydown', onKeydown, true);
  window.addEventListener('popstate', showFromUrl);
  let resizeTimer;
  window.addEventListener('resize', () => {
    tooltip.hide();
    clearTimeout(resizeTimer);
    // The picker is fitted once a redrawn chart has settled the tile's height (see refresh).
    resizeTimer = setTimeout(async () => {
      if (onStandouts) {   // the view measures the card again from scratch
        if (status === 'ready') renderStandouts();
        return;
      }
      if (drawnChartLayout === null) setShortHeader(isShortWindow());
      const redrawn = redrawChartIfLayoutChanged();
      fitTable();
      await redrawn;
      fitPickerToTile();
    }, RESIZE_DELAY_MS);
  });
  document.fonts.addEventListener('loadingdone', () => {   // the web font changes the widths of the names: measure again
    forgetMeasurements();
    fitTable();
    if (onStandouts && status === 'ready') { renderStandouts(); back.draw(); }
  });

  // F: turns the card over and back. It only means something on Standouts (and on the back, which is Standouts turned over). A front with
  // no season of this type has no back to turn to, but a back showing that message can still be turned face up.
  function turnCard() {
    if (onStandouts && status === 'ready' && (player[type] || back.isTurned())) back.turn(!back.isTurned());
  }

  return {
    open,
    showFromUrl,
    turnCard,
    state: () => ({ open: openId !== null, id: openId, status, type, tab, sort, hasChart: !$('tile-chart').hidden, standouts: onStandouts, standoutsSeason: chosenSeason, turned: back.isTurned() }),
  };
}
