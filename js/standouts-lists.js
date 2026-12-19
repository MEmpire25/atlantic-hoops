// Which stats a player stands out for in one season: the Best and Worst lists of the Standouts view. Pure functions, no page code.
//
// The pool is every published, ranked, numeric column on any tab, except the three Impact Aggregates (the chart and the figures show those)
// and the stats the owner marked as style stats (the Fingerprint back still marks those). A column that sits on two tabs counts once, under
// the first tab in tab order.
// Best takes the percentiles of 90 and up, best first; Worst the percentiles of 10 and under, worst first. Each list holds at most 6 lines
// and at most 2 from the same tab. When fewer than 5 pass the cut the list is topped up to 5 with the next stats in line, under the same
// per-tab cap. Stats with the same whole percentile are told apart by the share of other players ranked ahead of the player, then by tab
// order, then by column order. A stat is never in both lists: Best is picked first.
import { IMPACT_LINES } from './standouts-copy.js?v=b381fad69f';

const BEST_FROM_PERCENTILE = 90;
const WORST_UP_TO_PERCENTILE = 10;
const MOST_LINES = 6;
const FEWEST_LINES = 5;
const MOST_LINES_PER_TAB = 2;
const LEFT_OUT_KEYS = new Set(IMPACT_LINES.map((line) => line.key));

// Every ranked stat the card shows a mark for (the Fingerprint back draws all of them), in tab order and then column order:
// [{ column, tab, tabOrder, columnOrder }]. Style stats are in; the three Impact Aggregates are not.
export function buildRankedPool(manifest) {
  const columnsByKey = new Map(manifest.columns.map((column) => [column.key, column]));
  const pool = [];
  const seen = new Set();
  manifest.tabs.forEach((tab, tabOrder) => tab.columns.forEach(({ key }, columnOrder) => {
    const column = columnsByKey.get(key);
    const isRanked = column.rank !== 'none' && column.format !== 'text' && !LEFT_OUT_KEYS.has(key);
    if (seen.has(key) || !isRanked) return;
    seen.add(key);
    pool.push({ column, tab: tab.name, tabOrder, columnOrder });
  }));
  return pool;
}

// The stats that may be named in Best and Worst: the ranked pool without the owner's style stats.
export const buildStatPool = (manifest) => buildRankedPool(manifest).filter(({ column }) => !column.style);

// The pool's stats that the player has a percentile for in one season (`block` is his regular-season or playoffs block of the player
// file, `row` the season's position in it), each with the share of the other players ranked ahead of him.
function candidatesOf(pool, block, row) {
  const candidates = [];
  for (const stat of pool) {
    const percentile = block.pct[stat.column.key][row];
    if (percentile === null) continue;
    const rank = block.rank[stat.column.key][row];
    const ranked = block.of[stat.column.key][row];
    candidates.push({ stat, value: block.cols[stat.column.key][row], percentile, shareAhead: ranked > 1 ? (rank - 1) / (ranked - 1) : 0 });
  }
  return candidates;
}

const byPlace = (a, b) => a.stat.tabOrder - b.stat.tabOrder || a.stat.columnOrder - b.stat.columnOrder;

// The lines of one list. `inOrder` is the candidates best first for this list, `passesCut` says whether a candidate belongs on it by
// percentile, `excluded` holds the keys the other list already uses.
function pickLines(inOrder, passesCut, excluded) {
  const lines = [];
  const perTab = new Map();
  const add = (candidate) => {
    const tab = candidate.stat.tab;
    const isRepeat = lines.includes(candidate) || excluded.has(candidate.stat.column.key);
    if (isRepeat || (perTab.get(tab) ?? 0) >= MOST_LINES_PER_TAB) return;
    lines.push(candidate);
    perTab.set(tab, (perTab.get(tab) ?? 0) + 1);
  };
  for (const candidate of inOrder) {
    if (lines.length >= MOST_LINES || !passesCut(candidate)) break;
    add(candidate);
  }
  for (const candidate of inOrder) {
    if (lines.length >= FEWEST_LINES) break;
    add(candidate);
  }
  return lines;
}

// { best, worst }: lines of { stat, value, percentile, shareAhead }, in the order they are shown.
export function pickStandouts(pool, block, row) {
  const candidates = candidatesOf(pool, block, row);
  const bestFirst = [...candidates].sort((a, b) => b.percentile - a.percentile || a.shareAhead - b.shareAhead || byPlace(a, b));
  const worstFirst = [...candidates].sort((a, b) => a.percentile - b.percentile || b.shareAhead - a.shareAhead || byPlace(a, b));
  const best = pickLines(bestFirst, (candidate) => candidate.percentile >= BEST_FROM_PERCENTILE, new Set());
  const worst = pickLines(worstFirst, (candidate) => candidate.percentile <= WORST_UP_TO_PERCENTILE, new Set(best.map((line) => line.stat.column.key)));
  return { best, worst };
}
