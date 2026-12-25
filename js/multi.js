// Multi seasons mode: turns several season files into one table of one row per player.
//
//   season files -> keep each player's qualifying seasons -> one aggregated value per column -> a "season-like" object
//
// The result has the same shape as a single season file ({n, id, cols, searchNames}), so filtering, ranks, sorting and the
// table work on it unchanged. Extra fields: `contributed` (how many seasons had a value, for the cell tooltips), `cellNote`
// (the tooltip of one cell) and, in Multi, `seasonLists` and `tickedCount`.
// How each column is combined comes from the manifest's per-column `multi` rule (approved by the owner):
//   sum = total over the seasons; w_total / w_off / w_def = average weighted by TotalPoss / OffPoss / DefPoss;
//   the ball-screen rules (w_oBH ... w_dScreens) = average weighted by the player's screens in the role (see SCREEN_COUNT_PARTS);
//   w_dreb = average weighted by the player's exact defensive-rebound count of each season: a hidden whole number the season file
//   carries outside its columns (see `countWeights` in loadSeason).
// The aggregation works on a list of players with their own seasons (`aggregatePlayers`), so Best X can hand it a different
// window of seasons for every player.
import { normalizeForSearch } from './text.js?v=8ede3f750a';
import { SEASONS_KEY } from './multi-copy.js?v=8ede3f750a';

const POSSESSION_COLUMN = { w_total: 'TotalPoss', w_off: 'OffPoss', w_def: 'DefPoss' };
// A ball-screen rule weighs a season by the player's screens in the role(s) the column is about. The screen count is not a column:
// it is the published rate per 75 times the season's possessions / 75, rounded, which gives the whole count back. Each part is
// [rate column, possession column]; the share of both roles of one side adds its two parts.
const SCREEN_COUNT_PARTS = {
  w_oBH: [['oBH_Per75', 'OffPoss']],
  w_oScr: [['oScreener_Per75', 'OffPoss']],
  w_dBH: [['dBH_Per75', 'DefPoss']],
  w_dScr: [['dScreener_Per75', 'DefPoss']],
  w_oScreens: [['oBH_Per75', 'OffPoss'], ['oScreener_Per75', 'OffPoss']],
  w_dScreens: [['dBH_Per75', 'DefPoss'], ['dScreener_Per75', 'DefPoss']],
};
const DECIMALS = { int: 0, '1dp': 1, pct1: 1, pct2: 2, '2dp': 2, '3dp': 3 };   // display decimals of each column format (see format.js)

// A number shifted by `places` decimal places (positive: left to right). The shift goes through the number's text, so 1.35 becomes
// exactly 135 and never 134.99999999999999: the multiplication `value * 10 ** places` would give the binary fraction behind it.
function shiftDecimal(value, places) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  return Number(`${mantissa}e${Number(exponent) + places}`);
}

// The value of `scaledTotal / divisor` rounded half up (like the single-season export) to the column's decimals. `scaledTotal` is a
// whole number of units of the last shown decimal (see combineEntries). Everything stays in whole numbers up to the final shift: a weighted average that is exactly
// half-way (1.35 to one decimal) must round up, and it only does when no floating-point error can put it a hair below.
// The numbers stay far under Number.MAX_SAFE_INTEGER (even the largest scaled value x the largest weight x 800 rows x 27 seasons is about 4e12), so plain
// Numbers are exact here and no BigInt is needed.
export function roundedQuotient(scaledTotal, divisor, column) {
  const magnitude = Math.abs(scaledTotal);
  const doubled = 2 * magnitude + divisor;
  const rounded = (doubled - (doubled % (2 * divisor))) / (2 * divisor);   // floor(magnitude / divisor + 1/2), exact for whole numbers
  const value = shiftDecimal(rounded, -DECIMALS[column.format]);
  return scaledTotal < 0 && value !== 0 ? -value : value;
}

// Each player's qualifying seasons, oldest first: a season counts if MP reaches that season's floor.
// `loaded` is [{label, file}] sorted oldest first. Returns [{ entityId, seasons: [{label, cols, countWeights, row}] }].
export function qualifyingSeasonsByPlayer(loaded, floors) {
  const byPlayer = new Map();
  for (const { label, file } of loaded) {
    file.id.forEach((entityId, row) => {
      if (file.cols.MP[row] < floors[label]) return;
      if (!byPlayer.has(entityId)) byPlayer.set(entityId, { entityId, seasons: [] });
      byPlayer.get(entityId).seasons.push({ label, cols: file.cols, countWeights: file.countWeights, row });
    });
  }
  return [...byPlayer.values()];
}

// The position played in most of the player's seasons; a tie goes to the most recent of the tied positions.
function mostCommonPosition(seasons) {
  const counts = new Map();
  for (const { cols, row } of seasons) counts.set(cols.Pos[row], (counts.get(cols.Pos[row]) ?? 0) + 1);
  const best = Math.max(...counts.values());
  for (let index = seasons.length - 1; index >= 0; index--) {
    const position = seasons[index].cols.Pos[seasons[index].row];
    if (counts.get(position) === best) return position;
  }
}

function countScreens(rule, cols, row) {
  return SCREEN_COUNT_PARTS[rule].reduce((screens, [rateKey, possessionKey]) => screens + Math.floor(cols[rateKey][row] * cols[possessionKey][row] / 75 + 0.5), 0);
}

// What one entry counts for in a weighted column: its possessions, its screens for a ball-screen rule, or its exact hidden count
// for a count rule (`countWeights` maps the column's key to the whole numbers, one per row). Undefined when the entry has no exact
// count, which only happens for a season file that came without one: the entry then adds nothing, like a blank value.
function entryWeight(column, { cols, countWeights, row }) {
  const rule = column.multi;
  if (rule in POSSESSION_COLUMN) return cols[POSSESSION_COLUMN[rule]][row];
  if (rule in SCREEN_COUNT_PARTS) return countScreens(rule, cols, row);
  return countWeights.get(column.key)?.[row];
}

// Every rule starting with "w_" is a weighted average: by possessions, by screens, or by an exact count.
const isWeightedRule = (rule) => rule.startsWith('w_');

// One column over a list of entries ({ cols, countWeights, row }: a player's seasons here, the rows of a table in the Average row): the sum of the
// values, or for a weighted column the sum of value x weight, with the weights' sum and how many entries had a value.
// An entry with no value leaves the average (or total) out, together with its weight.
// The files hold values already rounded to the column's decimals, so each is summed as a whole number of its last shown decimal (`scaledTotal`:
// 1.35 at two decimals counts 135), and the weights are whole numbers (possessions, screens), so the sum is exact. The caller divides it with roundedQuotient.
export function combineEntries(entries, column) {
  const isWeighted = isWeightedRule(column.multi);
  const decimals = DECIMALS[column.format];
  let scaledTotal = 0;
  let weightTotal = 0;
  let used = 0;
  for (const entry of entries) {
    const value = entry.cols[column.key][entry.row];
    if (value === null) continue;
    const weight = isWeighted ? entryWeight(column, entry) : 1;
    if (weight === undefined) continue;
    used++;
    scaledTotal += shiftDecimal(value, decimals) * weight;
    weightTotal += weight;
  }
  return { scaledTotal, weightTotal, used, isWeighted };
}

// One column for all players: the aggregated values (rounded for display), per player how many seasons had a value, and per
// player the sum of the seasons' weights (the Average row needs it for a count rule: see `countWeights` in aggregatePlayers).
function aggregateColumn(players, column) {
  const values = [];
  const contributed = new Uint8Array(players.length);
  const weightTotals = [];

  players.forEach((player, index) => {
    const { scaledTotal, weightTotal, used, isWeighted } = combineEntries(player.seasons, column);
    contributed[index] = used;
    weightTotals.push(weightTotal);
    values.push(used === 0 ? null : roundedQuotient(scaledTotal, isWeighted ? weightTotal : 1, column));
  });
  return { values, contributed, weightTotals };
}

// The table for these players. `players` is [{ entityId, seasons: [{label, cols, countWeights, row}] }], seasons oldest first: each player is
// aggregated over exactly their own seasons. Has `Player`, `Pos` and the aggregated columns; the caller adds the Seasons column.
export function aggregatePlayers(manifest, players) {
  const newestSeason = (player) => player.seasons[player.seasons.length - 1];

  const cols = {
    Player: players.map((player) => newestSeason(player).cols.Player[newestSeason(player).row]),
    Pos: players.map((player) => mostCommonPosition(player.seasons)),
  };
  const contributed = new Map();
  // Column key -> each player's exact weight, for the columns of a count rule. This table's rows are players, not seasons, so the
  // Average row over it can only find the weight here: the sum of the counts of the seasons that had a value.
  const countWeights = new Map();
  for (const column of manifest.columns) {
    if (column.multi !== 'sum' && !isWeightedRule(column.multi)) continue;
    const aggregated = aggregateColumn(players, column);
    cols[column.key] = aggregated.values;
    contributed.set(column.key, aggregated.contributed);
    if (column.multi in manifest.count_weights) countWeights.set(column.key, aggregated.weightTotals);
  }

  return {
    n: players.length,
    id: players.map((player) => player.entityId),
    cols,
    searchNames: cols.Player.map(normalizeForSearch),
    contributed,
    countWeights,
  };
}

// `loaded` is [{label, file}] in any order; `tickedCount` is how many seasons the visitor ticked (some may add no player).
export function aggregateSeasons(manifest, seasonType, loaded) {
  const oldestFirst = [...loaded].sort((a, b) => a.label.localeCompare(b.label));
  const players = qualifyingSeasonsByPlayer(oldestFirst, manifest.min_mp[seasonType]);
  const table = aggregatePlayers(manifest, players);
  table.cols[SEASONS_KEY] = players.map((player) => player.seasons.length);
  table.seasonLists = players.map((player) => player.seasons.map((entry) => entry.label).reverse());   // newest first
  table.tickedCount = loaded.length;
  table.cellNote = (column, row) => multiCellNote(table, column, row);
  return table;
}

// Tooltip of a value built from fewer seasons than the player has in the table, or null when it needs none. `seasonCount` is how many
// seasons the player has. The table shows these cells muted and in italic.
export function fewerSeasonsNote(table, column, row, seasonCount) {
  const used = table.contributed.get(column.key)?.[row];
  if (used === undefined || used === 0 || used === seasonCount) return null;
  const kind = column.multi === 'sum' ? 'Total' : 'Average';
  return { fewer: true, text: `${kind} of ${used} of ${seasonCount} seasons: the others have no value for this column.` };
}

// Tooltip of one cell of a Multi table, or null when it needs none. The note's `fewer` is true for a value built from fewer
// seasons than the player qualified in.
function multiCellNote(table, column, row) {
  const seasonCount = table.cols[SEASONS_KEY][row];
  if (column.key === SEASONS_KEY) {
    const list = table.seasonLists[row];
    const span = list.length > 1 ? ` Span ${list[list.length - 1]} – ${list[0]}.` : '';
    return { fewer: false, text: `Qualified in ${seasonCount} of ${table.tickedCount} ticked seasons: ${list.join(', ')}.${span}` };
  }
  return fewerSeasonsNote(table, column, row, seasonCount);
}
