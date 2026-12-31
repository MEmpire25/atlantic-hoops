// Column filters: narrow the table by the values of up to five stat columns ("USG% at least 25", "TS% in the top quarter"). No page here: the
// functions take the season file and the filters and give rows or words back, so main.js only has to call them.
//
// A column filter is { key, mode, from, to }:
//   key   the column's manifest key,
//   mode  'value' (the number the cell shows) or 'percentile' (0-100 on the table's own scale, 100 = best),
//   from, to   the bounds, either may be null (an open end); at least one is set.
import { valueAsShown } from './format.js?v=ed8fd9ae50';
import { buildRankTable, lookupPercentile } from './ranks.js?v=ed8fd9ae50';

export const MAX_COLUMN_FILTERS = 5;

// ---------- filtering ----------
// The check one filter makes on one row. A blank value never passes: once a bound is set, players with no value are hidden.
// The percentile table is built once per filter, over `percentilePool`, and not once per row.
function rowTest(filter, season, percentilePool, column) {
  const values = season.cols[filter.key];
  let numberOf = (value) => valueAsShown(value, column);
  if (filter.mode === 'percentile') {
    const rankTable = buildRankTable(values, percentilePool, column.rank);
    numberOf = (value) => lookupPercentile(rankTable, value);
  }
  return (row) => {
    if (values[row] === null) return false;
    const number = numberOf(values[row]);
    return (filter.from === null || number >= filter.from) && (filter.to === null || number <= filter.to);
  };
}

// The rows of `rows` that pass every filter in `filters` (the ones that apply: the caller leaves out a paused filter). Percentiles are
// counted over `percentilePool`, which main.js chooses so that they match the table's own percentile chips.
export function narrowByColumnFilters(season, rows, filters, percentilePool, columnsByKey) {
  const tests = filters.map((filter) => rowTest(filter, season, percentilePool, columnsByKey.get(filter.key)));
  return rows.filter((row) => tests.every((passes) => passes(row)));
}

// Setting a filter on a column that already has one replaces it (it keeps its place); a new one goes to the end. Returns the new list.
export function withColumnFilter(filters, filter) {
  return filters.some((existing) => existing.key === filter.key)
    ? filters.map((existing) => (existing.key === filter.key ? filter : existing))
    : [...filters, filter];
}

// ---------- words ----------
const ordinal = (number) => {
  const lastTwo = number % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[number % 10] ?? 'th';
  return `${number}${suffix}`;
};

// A number as the site writes numbers: a real minus sign, never a hyphen.
const writtenNumber = (number) => String(number).replace('-', '−');

// "Rim FG% ≥ 65", "Rim FG% ≤ 70", "Rim FG% 60–70"; percentiles "PPP ≥ 75th pct", "PPP 40th–60th pct".
export function columnFilterText(filter, label) {
  const write = filter.mode === 'percentile' ? (number) => ordinal(number) : writtenNumber;
  const tail = filter.mode === 'percentile' ? ' pct' : '';
  if (filter.from !== null && filter.to !== null) return `${label} ${write(filter.from)}–${write(filter.to)}${tail}`;
  if (filter.from !== null) return `${label} ≥ ${write(filter.from)}${tail}`;
  return `${label} ≤ ${write(filter.to)}${tail}`;
}

// The number typed in a bound box: null when it is empty, NaN when it is not a number. The site writes a negative number with a real minus
// sign and a decimal point, so the box accepts those as typed or pasted from the page, and also a hyphen and a decimal comma.
export function parseBound(text) {
  const plain = text.trim().replace('−', '-').replace(',', '.');
  return plain === '' ? null : Number(plain);
}

// What the filter box says is wrong with typed bounds, or '' when they are fine. `from` and `to` are numbers or null; nothing typed yet is not an error.
export function boundsProblem(mode, from, to) {
  // Percentiles are whole numbers (the table's are rounded down), so "75.5th" would name nothing.
  const notAPercentile = (bound) => bound !== null && (!Number.isInteger(bound) || bound < 0 || bound > 100);
  if (mode === 'percentile' && (notAPercentile(from) || notAPercentile(to))) return 'Percentile is a whole number from 0 to 100.';
  if (from !== null && to !== null && from > to) return 'From is above To.';
  return '';
}
