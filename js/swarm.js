// Draws the margin note's swarm as SVG: the axis, the season box, one dot per row, and the marker for the row under the pointer.
// The positions come from swarm-layout.js; the colours are CSS classes (css/site.css), so both themes and the table's rank steps
// are followed from one place. Hand-drawn SVG like box-chart.js, no chart library.
import { DOT_RADIUS, LANE_LEFT } from './swarm-layout.js?v=0d2ed52d0c';
import { escapeHtml } from './text.js?v=0d2ed52d0c';

const MINUS = '−';
const AXIS_LABELS_RIGHT = 25;          // tick labels end here, right-aligned
const BOX_LEFT = 29;                   // the season box lies along the axis between the labels and the lane
const BOX_WIDTH = 6;
const TICK_SPACING = 55;               // about one tick per this many pixels of plot
const MARKER_RADIUS = 4.6;
const MARKER_RING_RADIUS = 6.6;
const CHIP_HEIGHT = 15;
const CHIP_TEXT_WIDTH = 6.1;           // average digit width of the chip's 10 px bold figures
const CHIP_PADDING = 9;
const LABEL_OFFSET = 10;               // from the marker's centre to its name

const px = (value) => value.toFixed(2);

// Round tick values, about one per TICK_SPACING pixels.
function niceTicks(min, max, plotHeight) {
  const wanted = Math.max(4, Math.round(plotHeight / TICK_SPACING));
  const rough = (max - min || 1) / wanted;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const step = (normalized < 1.5 ? 1 : normalized < 3 ? 2 : normalized < 7 ? 5 : 10) * magnitude;
  const ticks = [];
  for (let tick = Math.ceil(min / step - 1e-9) * step; tick <= max + 1e-9; tick += step) ticks.push(Number(tick.toFixed(10)));
  return { ticks, step };
}

function tickLabel(tick, step, column) {
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step) - 1e-9));
  const text = Math.abs(tick).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${tick < 0 ? MINUS : ''}${text}${column.format.startsWith('pct') ? '%' : ''}`;
}

function axisHtml(layout, column) {
  const { ticks, step } = niceTicks(layout.min, layout.max, layout.plotHeight);
  const lines = ticks.map((tick) =>
    `<line class="sw-grid${tick === 0 ? ' sw-zero' : ''}" x1="${LANE_LEFT - 4}" x2="${layout.width}" y1="${px(layout.yOf(tick))}" y2="${px(layout.yOf(tick))}"/>`);
  const labels = ticks.map((tick) =>
    `<text class="sw-tick" x="${AXIS_LABELS_RIGHT}" y="${px(layout.yOf(tick) + 3.5)}" text-anchor="end">${tickLabel(tick, step, column)}</text>`);
  const direction = `<text class="sw-tick sw-direction" x="0" y="8">${column.rank === 'none' ? 'highest ↑' : 'best ↑'}</text>`;
  return `<g>${lines.join('')}</g><g>${labels.join('')}${direction}</g>`;
}

// The league's published box for the season (middle half and median, whiskers), as on the player card.
function seasonBoxHtml(box, yOf) {
  const centerX = BOX_LEFT + BOX_WIDTH / 2;
  const top = Math.min(yOf(box.q1), yOf(box.q3));
  const height = Math.max(1, Math.abs(yOf(box.q1) - yOf(box.q3)));
  return `<path class="bx-wh" d="M${centerX} ${px(yOf(box.hi))}V${px(yOf(box.q3))}M${centerX} ${px(yOf(box.q1))}V${px(yOf(box.lo))}"/>` +
    `<rect class="bx-box" x="${BOX_LEFT}" y="${px(top)}" width="${BOX_WIDTH}" height="${px(height)}"/>` +
    `<line class="bx-med" x1="${BOX_LEFT}" x2="${BOX_LEFT + BOX_WIDTH}" y1="${px(yOf(box.med))}" y2="${px(yOf(box.med))}"/>`;
}

// `dotClass(row)` gives the dot's look: "s1".."s5" (a rank step), "s0" (no better or worse), "hidden" (a ring), plus " ringed" for rows to point out.
// Ringed dots are drawn last so a neighbour never covers their ring. `box` may be null (no published box for the season).
export function swarmHtml({ layout, column, box, dotClass, label }) {
  const circle = (dot) => `<circle class="sw-dot ${dotClass(dot.row)}" data-row="${dot.row}" cx="${px(layout.spineX + dot.x)}" cy="${px(dot.y)}" r="${DOT_RADIUS}"/>`;
  const isRinged = (dot) => dotClass(dot.row).includes('ringed');
  const dots = [...layout.dots.filter((dot) => !isRinged(dot)), ...layout.dots.filter(isRinged)].map(circle).join('');
  return `<svg class="swarm" width="${layout.width}" height="${layout.height}" role="img" aria-label="${escapeHtml(label)}">` +
    axisHtml(layout, column) + (box ? seasonBoxHtml(box, layout.yOf) : '') +
    `<g>${dots}</g><g class="sw-marker"></g></svg>`;
}

// The dot nearest to a point of the drawing, if one is within `reach` pixels.
export function nearestDot(layout, pointX, pointY, reach) {
  let nearest = null;
  let nearestDistance = reach;
  for (const dot of layout.dots) {
    const distance = Math.hypot(layout.spineX + dot.x - pointX, dot.y - pointY);
    if (distance <= nearestDistance) { nearest = dot; nearestDistance = distance; }
  }
  return nearest;
}

function shortName(name) {
  const pieces = name.split(' ');
  return pieces.length > 1 ?`${pieces[0][0]}. ${pieces.slice(1).join(' ')}` : name;
}

// Where the name goes: right of the marker, else left (never over the value chip), else the short form ("S. Curry") on either side,
// else the full name centred above the marker. The halo (CSS) keeps it readable over the dots.
function placeName(text, { name, rankHtml, x, y, width, chipRight }) {
  const fill = (shown) => { text.innerHTML = `<tspan class="sw-name">${escapeHtml(shown)}</tspan>${rankHtml}`; text.setAttribute('x', 0); return text.getBBox().width; };
  for (const shown of [name, shortName(name)]) {
    const textWidth = fill(shown);
    if (x + LABEL_OFFSET + textWidth <= width) { text.setAttribute('x', px(x + LABEL_OFFSET)); return; }
    if (x - LABEL_OFFSET - textWidth >= chipRight) { text.setAttribute('x', px(x - LABEL_OFFSET - textWidth)); return; }
  }
  const textWidth = fill(name);
  text.setAttribute('x', px(Math.max(chipRight, Math.min(width - textWidth, x - textWidth / 2))));
  text.setAttribute('y', px(y - 11));
}

// Draws the marker of one dot into the swarm's marker group: a bigger dot with a ring, a leader line to a value chip on the axis,
// and the name with its rank. `rank`: { number, step } or null for a row with no rank.
export function drawMarker(svg, layout, dot, { valueText, name, rank }) {
  const x = layout.spineX + dot.x;
  const chipWidth = valueText.length * CHIP_TEXT_WIDTH + CHIP_PADDING;
  const group = svg.querySelector('.sw-marker');
  group.innerHTML =
    `<line class="sw-leader" x1="${px(chipWidth)}" x2="${px(x - MARKER_RING_RADIUS)}" y1="${px(dot.y)}" y2="${px(dot.y)}"/>` +
    `<rect class="sw-chip" x="0" y="${px(dot.y - CHIP_HEIGHT / 2)}" width="${px(chipWidth)}" height="${CHIP_HEIGHT}" rx="2"/>` +
    `<text class="sw-chip-value" x="${px(chipWidth - 4.5)}" y="${px(dot.y + 3.6)}" text-anchor="end">${valueText}</text>` +
    `<circle class="sw-marker-ring" cx="${px(x)}" cy="${px(dot.y)}" r="${MARKER_RING_RADIUS}"/>` +
    `<circle class="sw-marker-dot" cx="${px(x)}" cy="${px(dot.y)}" r="${MARKER_RADIUS}"/>` +
    '<text class="sw-label"></text>';
  const rankHtml = rank ? `<tspan class="sw-rank r${rank.step}" dx="4">${rank.number}</tspan>` : '';
  const text = group.querySelector('.sw-label');
  text.setAttribute('y', px(dot.y + 3.8));
  placeName(text, { name, rankHtml, x, y: dot.y, width: layout.width, chipRight: chipWidth + 4 });
}

export function clearMarker(svg) {
  svg.querySelector('.sw-marker').innerHTML = '';
}
