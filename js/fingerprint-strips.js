// The strips of the Fingerprint: one SVG per tab row, a mark for every ranked stat at its percentile. The row's size is decided before the
// strips are drawn (fingerprint-fit.js), so each one is drawn at the size it has.
import { escapeHtml } from './text.js?v=7112ca16e7';

const SIDE_PADDING_PX = 4;      // inside the strip, so a mark at 0 or 100 and its dot stay inside it
const MIDDLE_TICK_HALF_PX = 5;
const NEAR_MARK_PX = 7;         // a pointer names the mark nearest to it within this distance
const NAMED_DOT_RADIUS = 3.8;
const NAMED_DOT_RADIUS_COMPACT = 3.2;
const COMPACT_ROW_PX = 18;      // rows shorter than this use the smaller dot (the compact set, see fingerprint-fit.js)
const MARK_MAX_HEIGHT_PX = 16;
const END_TENTH_FROM_PERCENTILE = 90;
const END_TENTH_UP_TO_PERCENTILE = 10;

const oneDecimal = (number) => number.toFixed(1);

const xOfPercentile = (width, percentile) => SIDE_PADDING_PX + (width - 2 * SIDE_PADDING_PX) * percentile / 100;

// The SVG of one strip: the two end tenths washed in their colours, the baseline, the 50 tick, a thin line per stat (in its step colour in
// the end tenths) and a dot on each named stat.
function stripSvg(tabRow, width, height, label) {
  const x = (percentile) => oneDecimal(xOfPercentile(width, percentile));
  const middle = height / 2;
  const markHeight = Math.min(height - 4, MARK_MAX_HEIGHT_PX);
  let svg = `<rect class="fp-zone fp-zone-lo" x="${x(0)}" y="1" width="${oneDecimal(xOfPercentile(width, 10) - xOfPercentile(width, 0))}" height="${height - 2}"/>` +
    `<rect class="fp-zone fp-zone-hi" x="${x(90)}" y="1" width="${oneDecimal(xOfPercentile(width, 100) - xOfPercentile(width, 90))}" height="${height - 2}"/>` +
    `<line class="fp-base" x1="${x(0)}" x2="${x(100)}" y1="${oneDecimal(middle)}" y2="${oneDecimal(middle)}"/>` +
    `<line class="fp-mid" x1="${x(50)}" x2="${x(50)}" y1="${oneDecimal(middle - MIDDLE_TICK_HALF_PX)}" y2="${oneDecimal(middle + MIDDLE_TICK_HALF_PX)}"/>`;
  for (const mark of tabRow.marks) {
    const end = mark.percentile >= END_TENTH_FROM_PERCENTILE ? ' fp-tick-hi' : mark.percentile <= END_TENTH_UP_TO_PERCENTILE ? ' fp-tick-lo' : '';
    svg += `<line class="fp-tick${end}" x1="${x(mark.percentile)}" x2="${x(mark.percentile)}" y1="${oneDecimal(middle - markHeight / 2)}" y2="${oneDecimal(middle + markHeight / 2)}"/>`;
  }
  for (const mark of [...tabRow.best, ...tabRow.worst]) {
    svg += `<circle class="fp-dot r${mark.ranking.step}" data-fp-key="${escapeHtml(mark.stat.column.key)}" cx="${x(mark.percentile)}" cy="${oneDecimal(middle)}" r="${height < COMPACT_ROW_PX ? NAMED_DOT_RADIUS_COMPACT : NAMED_DOT_RADIUS}"/>`;
  }
  return `<svg width="${width}" height="${height}" role="img" aria-label="${escapeHtml(label)}">${svg}<g class="fp-ring-layer"></g></svg>`;
}

// Draws every strip of the print. `rows` is markRows(...); the strips are in the same order. Returns what the pointer needs to find a mark.
export function drawStrips(printHost, rows, labelOf) {
  return [...printHost.querySelectorAll('.fp-strip')].map((element, index) => {
    const tabRow = rows[index];
    const width = Math.floor(element.clientWidth);
    element.innerHTML = stripSvg(tabRow, width, Math.floor(element.clientHeight), labelOf(tabRow));
    return { element, tabRow, width };
  });
}

// The mark nearest to a horizontal position inside a strip, within NEAR_MARK_PX, or null.
export function nearestMark(strip, clientX) {
  const x = clientX - strip.element.getBoundingClientRect().left;
  let nearest = null;
  for (const mark of strip.tabRow.marks) {
    const distance = Math.abs(xOfPercentile(strip.width, mark.percentile) - x);
    if (distance <= NEAR_MARK_PX && (nearest === null || distance < nearest.distance)) nearest = { mark, distance };
  }
  return nearest?.mark ?? null;
}

// Where a mark sits inside its strip, for the ring and for the flag.
export const markX = (strip, mark) => xOfPercentile(strip.width, mark.percentile);

const RING_RADIUS = 6;

// Rings one mark of a strip (or none: `mark` null clears the strip's ring).
export function ringMark(strip, mark) {
  const layer = strip.element.querySelector('.fp-ring-layer');
  layer.innerHTML = mark === null ? '' : `<circle class="fp-ring" cx="${oneDecimal(markX(strip, mark))}" cy="${oneDecimal(strip.element.clientHeight / 2)}" r="${RING_RADIUS}"/>`;
}
