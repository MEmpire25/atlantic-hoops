// Where every dot of the margin note's swarm goes. Pure geometry: values in, pixel positions out, nothing about the page.
//
// The swarm stands up: the value axis runs down the note, the best value at the top, and dots with similar values spread
// sideways around a spine so none overlap (a beeswarm: dots are placed, never jittered). The dot size is fixed; a column whose values
// crowd together gets a taller plot instead of smaller dots.

export const DOT_RADIUS = 2.6;
const DOT_PITCH = 6;                   // least distance between two dot centres: 0.8 px of air between neighbours
export const LANE_LEFT = 40;           // the dots' lane starts here; the room to its left holds the axis labels and the season box
const AIR_ABOVE = 20;                  // above the best dot: room for the "best ↑" label over a tick at the very top
const AIR_BELOW = 12;
const PLOT_HEIGHT_FIRST = 240;
const PLOT_HEIGHT_STEP = 10;
// A taller plot does not help a column whose players share exact values (steals per game in one decimal: a hundred players on one
// number): that stack is as wide as it is, whatever the height. Past this height the plot stops growing, and dots that cannot fit
// the lane move down to the next free spot instead.
const PLOT_HEIGHT_LAST = 800;
const FLOAT_SLACK = 1e-9;
const MOVE_DOWN_STEP = 2;             // how far a dot that does not fit moves down at a time, in pixels (a coarse step keeps the layout quick)

// The nearest free place on the spine's line for a dot at `y`: the spine itself, or a spot just touching a neighbour on either side.
function nearestFreeX(y, neighbours) {
  const candidates = [0];
  for (const neighbour of neighbours) {
    const reach = Math.sqrt(DOT_PITCH * DOT_PITCH - (y - neighbour.y) ** 2);
    candidates.push(neighbour.x + reach, neighbour.x - reach);
  }
  candidates.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  // The slack keeps a spot that exactly touches a neighbour from being refused because of rounding.
  const isFree = (x) => neighbours.every((neighbour) => (neighbour.x - x) ** 2 + (y - neighbour.y) ** 2 >= DOT_PITCH * DOT_PITCH - FLOAT_SLACK);
  return candidates.find(isFree) ?? 0;
}

// Greedy placement: dots are taken from the top; each goes to the free spot nearest the spine, and only has to avoid the dots less than
// one pitch away. With `mayMoveDown`, a dot whose spot would lie outside the lane (`laneRoom` from the spine) moves down until it fits.
// Returns the widest distance from the spine any dot needed, or Infinity as soon as a dot does not fit (when it may not move down).
function placeSideways(dots, laneRoom, mayMoveDown) {
  dots.sort((a, b) => a.y - b.y || a.row - b.row);
  const placed = [];
  let mostMovedDown = 0;
  let widest = 0;
  for (const dot of dots) {
    const valueY = dot.y;
    // Earlier dots are sorted by their value's place, not by where they ended up, so the scan allows for the largest move so far.
    let near = [];
    for (let before = placed.length - 1; before >= 0 && valueY - placed[before].valueY < DOT_PITCH + mostMovedDown; before--) near.push(placed[before]);

    let inReach = near.filter((other) => Math.abs(dot.y - other.y) < DOT_PITCH);
    dot.x = nearestFreeX(dot.y, inReach);
    while (mayMoveDown && Math.abs(dot.x) > laneRoom) {
      dot.y += MOVE_DOWN_STEP;
      near = near.filter((other) => other.y > dot.y - DOT_PITCH);   // a dot that has moved down never meets those left far above it again
      inReach = near.filter((other) => Math.abs(dot.y - other.y) < DOT_PITCH);
      dot.x = nearestFreeX(dot.y, inReach);
    }
    if (!mayMoveDown && Math.abs(dot.x) > laneRoom) return Infinity;   // this height does not fit: no need to place the rest
    dot.valueY = valueY;
    mostMovedDown = Math.max(mostMovedDown, dot.y - valueY);
    widest = Math.max(widest, Math.abs(dot.x));
    placed.push(dot);
  }
  return widest;
}

// `entries`: [{ row, value }] for every row with a value. `direction`: the column's manifest rank ("lower" puts the lowest value at the top,
// anything else the highest). `width`: the swarm's width in pixels.
// Returns { dots: [{ row, value, x, y }] (x from the spine), spineX, plotHeight, height, yOf(value), min, max, width }.
export function layoutSwarm(entries, direction, width) {
  const values = entries.map((entry) => entry.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const lowestAtTop = direction === 'lower';
  const laneRoom = (width - LANE_LEFT) / 2 - DOT_RADIUS - 1;

  const drawAt = (plotHeight, mayMoveDown) => {
    const yOf = (value) => AIR_ABOVE + ((lowestAtTop ? value - min : max - value) / span) * plotHeight;
    const dots = entries.map((entry) => ({ row: entry.row, value: entry.value, y: yOf(entry.value), x: 0 }));
    return { dots, yOf, fits: placeSideways(dots, laneRoom, mayMoveDown) <= laneRoom };
  };

  // The smallest plot height at which the widest row fits. Every step is tried in order: it is quick, because a height that does not fit is
  // given up on at its first dot that sticks out, and a shortcut such as halving could settle on a taller plot than needed (a taller plot
  // does not always fit where a shorter one did).
  let plotHeight = PLOT_HEIGHT_FIRST;
  while (plotHeight < PLOT_HEIGHT_LAST && !drawAt(plotHeight, false).fits) plotHeight += PLOT_HEIGHT_STEP;
  const { dots, yOf } = drawAt(plotHeight, true);   // dots move down only when even the last height did not fit

  const lowestDotY = Math.max(plotHeight + AIR_ABOVE, ...dots.map((dot) => dot.y));   // a dot that moved down may end below the plot
  return { dots, spineX: LANE_LEFT + (width - LANE_LEFT) / 2, plotHeight, height: Math.ceil(lowestDotY) + AIR_BELOW, yOf, min, max, width };
}
