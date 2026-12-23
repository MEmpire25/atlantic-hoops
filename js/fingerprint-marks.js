// What the Fingerprint back draws for one player-season: one row per tab, and in it one mark for every ranked stat the player has a
// percentile for. Pure functions, no page code.
//
// The stats that are named at the two ends of a row are the Best and Worst lines of the Standouts view (pickStandouts), so the two faces
// never disagree. A style stat is a mark like any other but is never named, because pickStandouts never picks one.
import { playerCellRanking } from './ranks.js?v=f8d61f84e1';

// The marks of one season in tab and column order, grouped by tab:
//   [{ tab, marks: [{ stat, value, percentile, ranking }], best: [mark], worst: [mark] }]
// `best` and `worst` are the row's named marks, in the order of the Standouts lists (the best first; the worst first). `rankedPool` is
// buildRankedPool(manifest) and `standouts` is pickStandouts' { best, worst }. A tab with no mark that season has no row. `block` is the
// player's regular-season or playoffs block, `row` the season's position in it.
export function markRows(rankedPool, standouts, block, row) {
  const rows = [];
  const markOfStat = new Map();
  for (const stat of rankedPool) {
    const percentile = block.pct[stat.column.key][row];
    if (percentile === null) continue;
    let tabRow = rows[rows.length - 1];
    if (tabRow?.tab !== stat.tab) {
      tabRow = { tab: stat.tab, marks: [], best: [], worst: [] };
      rows.push(tabRow);
    }
    const mark = { stat, value: block.cols[stat.column.key][row], percentile, ranking: playerCellRanking(block, stat.column.key, row, 'percentile') };
    tabRow.marks.push(mark);
    markOfStat.set(stat.column.key, mark);
  }
  for (const tabRow of rows) {
    for (const side of ['best', 'worst']) {
      tabRow[side] = standouts[side].filter((line) => line.stat.tab === tabRow.tab).map((line) => markOfStat.get(line.stat.column.key));
    }
  }
  return rows;
}

export const countMarks = (rows) => rows.reduce((total, tabRow) => total + tabRow.marks.length, 0);
