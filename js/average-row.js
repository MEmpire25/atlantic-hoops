// The values of the table's "Average" row. No DOM here: the row's values come from the rows, the columns and nothing else.
//
// Rates and percentages are averaged weighted by possessions (ball-screen columns by screens, the push-rate columns by defensive rebounds), with each column's own Multi rule (the manifest's `multi`, see multi.js).
// Counts (GP, MP, shot counts) are the plain average per player. Columns Multi hides (Team, Pos, Age: the owner wants no average age) and
// columns that cannot be averaged (text, and the Seasons column of Multi) have no value. Values are rounded half up to the decimals the
// column shows, like the player rows.
import { combineEntries, roundedQuotient } from './multi.js?v=8ede3f750a';

function averageOfColumn(entries, column) {
  if (column.format === 'text' || column.multi === 'hidden' || column.multi === 'special') return null;
  const { scaledTotal, weightTotal, used, isWeighted } = combineEntries(entries, column);
  if (used === 0) return null;
  return roundedQuotient(scaledTotal, isWeighted ? weightTotal : used, column);
}

// Column key -> average (a number, or null for a column with nothing to average). `rows` are the season's row indexes the average is over.
export function averageValues(season, columns, rows) {
  const entries = rows.map((row) => ({ cols: season.cols, countWeights: season.countWeights, row }));
  return new Map(columns.map((column) => [column.key, averageOfColumn(entries, column)]));
}
