// Number display. The data files are already rounded and scaled; this only formats.

const MINUS = '−';   // a true minus sign, never a hyphen

function formatMagnitude(magnitude, format) {
  switch (format) {
    case 'int': return Math.round(magnitude).toLocaleString('en-US');
    case '1dp': return magnitude.toFixed(1);
    case '2dp': return magnitude.toFixed(2);
    case '3dp': return magnitude.toFixed(3);   // the adjusted PPP columns sit close together, so three decimals are needed to separate players
    case 'pct1': return `${magnitude.toFixed(1)}%`;
    case 'pct2': return `${magnitude.toFixed(2)}%`;   // small shares (per drive) that need two decimals to separate players
    default: return String(magnitude);
  }
}

// `column` is the manifest entry. "+" is shown on positive values of columns flagged `signed` (they cross zero).
export function formatValue(value, column) {
  const text = formatMagnitude(Math.abs(value), column.format);
  if (value < 0) return MINUS + text;
  if (value > 0 && column.signed) return `+${text}`;
  return text;
}

// The number a cell shows, as a number: "54.2%" gives 54.2, "−1.50" gives -1.5, "1,234" gives 1234. A column filter compares this, so a
// bound typed as 54.2 meets exactly the cells that read 54.2, rounded the way the cells are.
export function valueAsShown(value, column) {
  return Number(formatValue(value, column).replace(MINUS, '-').replace(/[+%,]/g, ''));
}
