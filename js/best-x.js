// Best X seasons mode: every player's best stretch of X qualifying seasons, as one row per player.
//
//   season files of one type -> each player's qualifying seasons -> their best window of X -> the Multi aggregation over it
//
// No page code here: the functions take the loaded season files and return plain data, so the same code runs in the page and in the
// checks. A "window" is X seasons that follow each other in the player's own list of qualifying seasons (multi.js decides which
// seasons qualify: the same test as Multi). Seasons below the minutes floor, or without a row, are skipped.
import { qualifyingSeasonsByPlayer, aggregatePlayers, fewerSeasonsNote } from './multi.js?v=f960041315';
import { SEASONS_KEY } from './multi-copy.js?v=f960041315';
import { seasonsCellTip, endYear } from './best-x-copy.js?v=f960041315';

export const MIN_X = 3;
export const MAX_X = 10;
export const DEFAULT_X = 5;

const JUDGED_BY = 'Score';          // a window is judged by Impact Aggregate, whatever tab or sort is on screen
const WEIGHTED_BY = 'TotalPoss';    // and seasons count in proportion to their possessions
const REGULAR_SEASON_GAP_LIMIT = 3; // Regular Season: a window may not skip this many seasons in a row; Playoffs have no limit

// How good a window is: the possession-weighted average of the judged column (summed oldest season first, unrounded) and the plain
// average, which breaks an exact tie. `run` is the window's seasons, oldest first.
function scoreWindow(run) {
  let weightedTotal = 0;
  let possessionTotal = 0;
  let plainTotal = 0;
  for (const { cols, row } of run) {
    weightedTotal += cols[JUDGED_BY][row] * cols[WEIGHTED_BY][row];
    possessionTotal += cols[WEIGHTED_BY][row];
    plainTotal += cols[JUDGED_BY][row];
  }
  return { run, score: weightedTotal / possessionTotal, plainAverage: plainTotal / run.length };
}

// The window's season scores, best first: the third tie-break (best season, then the 2nd best, and so on).
function scoresBestFirst({ run }) {
  return run.map(({ cols, row }) => cols[JUDGED_BY][row]).sort((a, b) => b - a);
}

// True when window `a` beats window `b`: higher score; then higher plain average; then the better season scores, best first;
// then the more recent window (windows of one player never end in the same season).
function beats(a, b, positionOf) {
  if (a.score !== b.score) return a.score > b.score;
  if (a.plainAverage !== b.plainAverage) return a.plainAverage > b.plainAverage;
  const aScores = scoresBestFirst(a);
  const bScores = scoresBestFirst(b);
  for (let index = 0; index < aScores.length; index++) {
    if (aScores[index] !== bScores[index]) return aScores[index] > bScores[index];
  }
  return positionOf(a.run[a.run.length - 1]) > positionOf(b.run[b.run.length - 1]);
}

// Seasons skipped inside a regular-season window are counted in the league's list of seasons, not the player's.
function hasTooLongGap(run, positionOf) {
  return run.some((entry, index) => index > 0 && positionOf(entry) - positionOf(run[index - 1]) - 1 >= REGULAR_SEASON_GAP_LIMIT);
}

function bestWindowOf(player, size, seasonType, positionOf) {
  let best = null;
  for (let start = 0; start + size <= player.seasons.length; start++) {
    const run = player.seasons.slice(start, start + size);
    if (seasonType === 'rs' && hasTooLongGap(run, positionOf)) continue;
    const candidate = scoreWindow(run);
    if (best === null || beats(candidate, best, positionOf)) best = candidate;
  }
  return best;
}

// The league seasons between a window's first and last season that the window leaves out, oldest first.
function skippedSeasons(run, leagueLabels, positionOf) {
  const inWindow = new Set(run.map((entry) => entry.label));
  return leagueLabels.slice(positionOf(run[0]), positionOf(run[run.length - 1]) + 1).filter((label) => !inWindow.has(label));
}

// Each player's best window of `size` seasons: [{ entityId, seasons: [{label, cols, row}] oldest first, skipped: [label] }].
// Players with fewer than `size` qualifying seasons, or no allowed window, are left out. `loaded` is [{label, file}], every season of the type.
export function findWindows(manifest, seasonType, size, loaded) {
  const oldestFirst = [...loaded].sort((a, b) => a.label.localeCompare(b.label));
  const leagueLabels = oldestFirst.map((entry) => entry.label);
  const positions = new Map(leagueLabels.map((label, position) => [label, position]));
  const positionOf = (entry) => positions.get(entry.label);

  const windows = [];
  for (const player of qualifyingSeasonsByPlayer(oldestFirst, manifest.min_mp[seasonType])) {
    const best = bestWindowOf(player, size, seasonType, positionOf);
    if (best) windows.push({ entityId: player.entityId, seasons: best.run, skipped: skippedSeasons(best.run, leagueLabels, positionOf) });
  }
  return windows;
}

const startYear = (label) => Number(label.slice(0, 4));

// "'16–'22": the end years of the window's first and last season.
const windowLabel = (seasons) => `${endYear(seasons[0].label)}–${endYear(seasons[seasons.length - 1].label)}`;

// A number that orders windows by their last season, then their first (start years are four digits).
const windowSortKey = (seasons) => startYear(seasons[seasons.length - 1].label) * 10000 + startYear(seasons[0].label);

// The tooltip of a Seasons cell: the window's seasons and the ones it skips.
const seasonsCellNote = ({ seasons, skipped }) => ({ fewer: false, ...seasonsCellTip(seasons.map((entry) => entry.label), skipped) });

// The Best X table: one row per player over exactly their window, in the shape of a season file (see multi.js). `cols.Seasons` holds the
// window's label, `sortKeys.Seasons` the numbers that order it, `fewestMinutes` the lowest total MP of any row.
export function aggregateBestX(manifest, seasonType, size, loaded) {
  const windows = findWindows(manifest, seasonType, size, loaded);
  const table = aggregatePlayers(manifest, windows);
  table.cols[SEASONS_KEY] = windows.map(({ seasons }) => windowLabel(seasons));
  table.sortKeys = { [SEASONS_KEY]: windows.map(({ seasons }) => windowSortKey(seasons)) };
  table.fewestMinutes = Math.min(...table.cols.MP);   // a Min MP at or below it filters nobody
  table.cellNote = (column, row) => (column.key === SEASONS_KEY ? seasonsCellNote(windows[row]) : fewerSeasonsNote(table, column, row, size));
  return table;
}