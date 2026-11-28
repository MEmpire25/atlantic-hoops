// The column width rule for the stats table on a desktop window. Pure arithmetic on widths measured elsewhere (measure.js): no page, no DOM.
//
// A column has two widths at every spacing step: `natural`, with its header on one line (name, sort triangle and "i" button side by side),
// and `twoLine`, the narrowest it can be with the name on two lines. Given the width the table may fill:
//   a. the natural widths at the roomiest step fit: draw them, the table is as wide as its columns and the box has space on its right;
//   b. otherwise, if the two-line widths fit at that step, fill the box: the columns whose header gains least from a wider column
//      keep one line, the rest wrap, and what is left is shared evenly, so the table is exactly as wide as the box;
//   c. otherwise do the same at each tighter step in turn. If even the tightest step with two-line headers is too wide, draw that and let
//      the box scroll sideways.

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// Branch b: every column starts at its two-line width. Columns are upgraded to their natural width, cheapest upgrade first, while the
// spare width lasts; the rest is shared evenly (any odd pixels go to the last columns) so the widths add up to `available`.
function fillTheBox(natural, twoLine, available) {
  let spare = available - sum(twoLine);
  const widths = [...twoLine];
  const cheapestFirst = natural.map((unused, index) => index)
    .sort((a, b) => (natural[a] - twoLine[a]) - (natural[b] - twoLine[b]) || a - b);
  for (const index of cheapestFirst) {
    const cost = natural[index] - twoLine[index];
    if (cost > spare) break;
    widths[index] = natural[index];
    spare -= cost;
  }
  const share = Math.floor(spare / widths.length);
  const leftOver = spare - share * widths.length;
  return widths.map((width, index) => width + share + (index >= widths.length - leftOver ? 1 : 0));
}

// `steps`: the spacing steps, roomiest first. `widthsAt(step)` returns { natural: [px], twoLine: [px] } for every column.
// Returns { branch, how, step, widths, scrolls }: `how` says how the widths were chosen ('natural', 'fill' or 'scroll').
export function decideWidths(steps, widthsAt, available) {
  let widths;
  for (const [index, step] of steps.entries()) {
    widths = widthsAt(step);
    const branch = index === 0 ? 'a' : 'c';
    if (sum(widths.natural) <= available) return { branch, how: 'natural', step, widths: widths.natural, scrolls: false };
    if (sum(widths.twoLine) <= available) {
      return { branch: index === 0 ? 'b' : 'c', how: 'fill', step, widths: fillTheBox(widths.natural, widths.twoLine, available), scrolls: false };
    }
  }
  return { branch: 'c', how: 'scroll', step: steps[steps.length - 1], widths: widths.twoLine, scrolls: true };
}
