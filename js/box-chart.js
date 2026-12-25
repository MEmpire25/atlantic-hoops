// The player tile's chart: one box plot per season (the league that season), with the player's own value marked.
// Hand-drawn SVG, no chart library: the quartiles, whiskers and outliers arrive precomputed in the box files, so nothing
// is calculated here except where to put things on the screen. Colors come from css variables, so both themes work.
//
// Wide screens draw boxes standing up, one column per season, time running left to right. On a phone every season is a
// horizontal row instead, newest first, so all seasons are reached by the page's normal vertical scroll.
//
// entry = {                       one per season from the player's first to last season of the type, oldest first
//   season:    '2024-25',
//   live:      true while the season is being played,
//   box:       { q1, med, q3, lo, hi, out } or null when nobody has a value that season,
//   hasRow:    whether the player has a row that season (a season in the middle of a career can have none),
//   marker:    null, or { value, rank, percentile, number, step }: the player's value, and the rank or percentile to show
//              (`number`, colored by `step`) which is null for columns without a rank direction,
//   windowPart: 'counted' for a season of the Best X window the card was opened from, 'skipped' for a season between the window's first
//              and last that it leaves out, null for any other season (and for every season when the card was not opened from Best X),
// }
//
// Drawn with a `bracketLabel` ({ full, short }: a card opened from Best X), the chart also has a bracket over the counted seasons with that
// label set into it; the rows (phone) use the short label, or none, when the full one is longer than the bracket's longest solid run.
//
// Layers, bottom to top: gridlines, the league boxes (one group per season, which also carries the hover text), the player's
// line, the player's markers and labels. The top layer takes no pointer events, so the hover text works over a marker too.
import { formatValue } from './format.js?v=8ede3f750a';
import { escapeHtml } from './text.js?v=8ede3f750a';
import { columnLabel } from './column-label.js?v=8ede3f750a';
import { IN_PROGRESS_LABEL } from './player-copy.js?v=8ede3f750a';

const MINUS = '−';
const FALLBACK_WIDTH = 600;
const AXIS_TICKS_WANTED = 5;
const FAR_OUTLIER_SHARE = 0.45;   // if the whiskers span less than this much of the full range, far outliers are clipped to edge arrows
const AXIS_PADDING_SHARE = 0.05;
const MARKER_RADIUS = 3.8;
const MARKER_RADIUS_LIVE = 4.6;   // the season in progress
const OUTLIER_RADIUS = 1.4;

// Standing boxes
const AXIS_WIDTH = 46;            // the value axis on the left stays put while the seasons scroll
const RIGHT_PADDING = 10;         // empty space after the newest season, so its label never touches the edge
const MIN_SLOT = 44;              // narrowest column of one season; the label above a marker needs this much
const MAX_SLOT = 72;
const LABEL_REACH = 29;           // the tallest label (the value) stands this far above its marker, with its halo
const PLOT_TOP = LABEL_REACH + 3; // room above the plot for that label, whichever value is highest
const PLOT_BOTTOM = 38;           // season label and "in progress"
const PLOT_BOTTOM_LABEL_RISE = 22;   // those two texts' baselines, measured up from the bottom of the chart
const PLOT_BOTTOM_LIVE_RISE = 9;
// The chart's height is chosen by the card (player-tile.js) from the room its body has left. Below the first height the lines
// can no longer be read, so the card scrolls instead of squeezing; below the second one the gridlines are thinned out.
export const MIN_CHART_HEIGHT = 220;
export const COMFORTABLE_CHART_HEIGHT = 260;
// The Best X bracket on standing boxes sits in a band of its own above the plot, so the drawing is this much taller than without it.
// Line and ticks as distances inside the band; the label starts after the first tick and 7 px of line plus a 5 px gap.
export const BRACKET_BAND = 22;
const BRACKET_LINE_Y = 9;
const BRACKET_TICK = 7;
const BRACKET_END_INSET = 5;       // the end ticks stand this far inside the first and last counted slots
const BRACKET_SOLID_INSET = 3;     // a solid run stops and starts this far inside the slot next to a skipped season
const BRACKET_DOTS_START = 2;      // the dots over a skipped season begin this far past the slot before it, and end this far before the slot after
const BRACKET_DOTS_END = 1;
const BRACKET_LABEL_LEAD = 12;     // from the first tick to the label (and from the label to the last tick, which the label must not pass)
const BRACKET_LABEL_BASELINE = 3.6;   // the label's baseline under the line
const BRACKET_LABEL_VIEW_INSET = 6;   // a label kept in view stands this far from the visible left edge
const BRACKET_CLEARANCE = 8;       // the bracket's ticks end at least this far above the highest thing under them (text boxes reach a little past LABEL_REACH)
const BOX_WIDTH_MAX = 16;
const BOX_WIDTH_SHARE = 0.36;     // of a season's slot
const SNAP_DELAY_MS = 140;
// Labels above a marker, as distances from its center to the text's baseline: the rank number just above the marker, the value
// above that. A column without a rank shows the value alone, in the rank number's place.
const RANK_RISE = 8.5;
const VALUE_RISE = 20;
const VALUE_ONLY_RISE = 9;

// Rows (phone)
const ROW_HEIGHT = 26;
const ROW_LABEL_WIDTH = 96;
// Row end, right to left: 4 px margin, rank column (28 px, right-aligned), 4 px gap, value column (50 px, right-aligned), 8 px gap,
// then the plot. The widest rank (3 digits) is about 19 px and the widest value ("−100.0%") about 46 px, so nothing is clipped.
const ROW_END_MARGIN = 4;
const ROW_RANK_WIDTH = 28;
const ROW_VALUE_WIDTH = 50;
const ROW_GAP = 4;
const ROW_PLOT_GAP = 8;
const ROW_PLOT_MIN_WIDTH = 60;
const ROW_BOX_HEIGHT = 10;
// The Best X bracket on rows stands in a strip between the plot and the value column, which takes the plot's width: left to right, a gap,
// the ticks (pointing left, at the plot), the line, the rotated label (its baseline is LABEL_OFFSET right of the line) and a gap to the value column.
const ROW_BRACKET_PLOT_GAP = 2;
const ROW_BRACKET_TICK = 6;
const ROW_BRACKET_LABEL_OFFSET = 11;
const ROW_BRACKET_VALUE_GAP = 2;
const ROW_BRACKET_STRIP = ROW_BRACKET_PLOT_GAP + ROW_BRACKET_TICK + ROW_BRACKET_LABEL_OFFSET + ROW_BRACKET_VALUE_GAP;
const ROW_BRACKET_END_INSET = 4;   // the end ticks stand this far inside the first and last counted rows
const ROW_BRACKET_RUN_INSET = 2;   // a solid run stops and starts this far inside the row next to a skipped season
const ROW_BRACKET_DOTS_INSET = 1;
const ROW_BRACKET_LABEL_SPARE = 4; // the label leaves this much of the solid run free at each end

// Coordinates are written with one decimal: precise enough for the screen, short in the markup.
const px = (number) => number.toFixed(1);

// ---------- axis ----------
function niceTicks(min, max) {
  const rough = (max - min) / AXIS_TICKS_WANTED;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normal = rough / magnitude;
  const step = (normal < 1.5 ? 1 : normal < 3 ? 2 : normal < 7 ? 5 : 10) * magnitude;
  const ticks = [];
  for (let tick = Math.ceil(min / step - 1e-9) * step; tick <= max + 1e-9; tick += step) ticks.push(+tick.toFixed(10));
  return { ticks, step };
}

function tickLabel(tick, step, column) {
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step) - 1e-9));
  const digits = Math.abs(tick).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (tick < 0 ? MINUS : '') + digits + (column.format.startsWith('pct') ? '%' : '');
}

// The value range the chart shows. A few extreme outliers must not squash the boxes, so the range is cut near the
// whiskers and the far dots are drawn as small arrows at the edge. Null when there is nothing to draw.
function chartDomain(entries) {
  let whiskerMin = Infinity, whiskerMax = -Infinity, allMin = Infinity, allMax = -Infinity;
  const take = (value, isWhiskerOrMarker) => {
    if (isWhiskerOrMarker) { whiskerMin = Math.min(whiskerMin, value); whiskerMax = Math.max(whiskerMax, value); }
    allMin = Math.min(allMin, value);
    allMax = Math.max(allMax, value);
  };
  for (const { box, marker } of entries) {
    if (box) { take(box.lo, true); take(box.hi, true); box.out.forEach((value) => take(value, false)); }
    if (marker) take(marker.value, true);
  }
  if (!isFinite(whiskerMin)) return null;

  let min = allMin, max = allMax;
  const whiskerSpan = whiskerMax - whiskerMin;
  if (whiskerSpan > 0 && whiskerSpan / (allMax - allMin) < FAR_OUTLIER_SHARE) {
    min = Math.max(allMin, whiskerMin - whiskerSpan * 0.3);
    max = Math.min(allMax, whiskerMax + whiskerSpan * 0.3);
  }
  if (max === min) { max += 1; min -= 1; }
  const padding = (max - min) * AXIS_PADDING_SHARE;
  min -= padding;
  max += padding;
  return { min, max, ...niceTicks(min, max) };
}

// ---------- pieces shared by both orientations ----------
function tipText(entry, column) {
  const live = entry.live ? ` (${IN_PROGRESS_LABEL})` : '';
  let marker;
  if (entry.marker) {
    marker = formatValue(entry.marker.value, column);
    if (entry.marker.number !== null) marker += `, rank ${entry.marker.rank}, percentile ${entry.marker.percentile}`;
  } else {
    marker = entry.hasRow ? 'no value' : 'no row (below the minutes floor)';
  }
  const { box } = entry;
  const league = box
    ? `. League median ${formatValue(box.med, column)}, middle half ${formatValue(box.q1, column)} to ${formatValue(box.q3, column)}`
    : '. No league data for this column';
  return `${entry.season}${live}: ${marker}${league}`;
}

// The player's value, as a label with a halo (its color is the page's text color).
function valueLabelSvg(x, baselineY, marker, column, anchor) {
  return `<text class="tv lab" x="${px(x)}" y="${px(baselineY)}" text-anchor="${anchor}">${escapeHtml(formatValue(marker.value, column))}</text>`;
}

// The rank (or the percentile, in Percentile mode) in its rank color, as plain digits like the table's.
function rankLabelSvg(x, baselineY, marker, anchor) {
  return `<text class="rank-num lab rk${marker.step}" x="${px(x)}" y="${px(baselineY)}" text-anchor="${anchor}">${marker.number}</text>`;
}

// The player's line: one polyline for each run of seasons that have a marker, so the line breaks where a season has none.
// `points` holds one [x, y] per season, or null for a season without a marker. A run of one season has nothing to join.
function playerLineHtml(points) {
  const runs = [[]];
  for (const point of points) {
    if (point) runs[runs.length - 1].push(point);
    else if (runs[runs.length - 1].length > 0) runs.push([]);
  }
  return runs.filter((run) => run.length > 1)
    .map((run) => `<polyline class="pl" points="${run.map(([x, y]) => `${px(x)},${px(y)}`).join(' ')}"/>`).join('');
}

function markerRadius(entry) {
  return entry.live ? MARKER_RADIUS_LIVE : MARKER_RADIUS;
}

function slotOpen(entry, column, x, y, width, height) {
  return `<g class="slot" data-season="${entry.season}"><rect class="band" x="${px(x)}" y="${px(y)}" width="${px(width)}" height="${px(height)}"/><title>${escapeHtml(tipText(entry, column))}</title>`;
}

function edgeArrowHtml(points) {
  return `<path class="bx-edge" d="M${points.map(([x, y]) => `${px(x)} ${px(y)}`).join('L')}Z"/>`;
}

// The class of a season's axis label: the season in progress in accent, the counted seasons of a Best X window in bold.
const seasonLabelClasses = (entry) => `ax${entry.live ? ' now' : ''}${entry.windowPart === 'counted' ? ' counted' : ''}`;

// The Best X window's counted seasons as runs of neighbouring entries: [{ first, last }] as positions in `entries`. A skipped season ends a run.
function countedRuns(entries) {
  const runs = [];
  let inRun = false;
  entries.forEach((entry, position) => {
    if (entry.windowPart === 'counted') {
      if (inRun) runs[runs.length - 1].last = position; else runs.push({ first: position, last: position });
    }
    inRun = entry.windowPart === 'counted';
  });
  return runs;
}

// ---------- Best X bracket on standing boxes ----------
// Left to right: a tick pointing down, a short line, the label, the line on to a tick at the other end. Over a skipped season the line is
// dots, and no ticks stand at the gap. The label is a `text` the caller keeps in view (see keepBracketLabelInView).
function standingBracketHtml(runs, slot, label) {
  const lastRun = runs.length - 1;
  const left = runs[0].first * slot + BRACKET_END_INSET;
  const right = (runs[lastRun].last + 1) * slot - BRACKET_END_INSET;
  let line = `M${px(left)} ${BRACKET_LINE_Y + BRACKET_TICK}V${BRACKET_LINE_Y}`;
  let dots = '';
  runs.forEach((run, index) => {
    const start = index === 0 ? left : run.first * slot + BRACKET_SOLID_INSET;
    const end = index === lastRun ? right : (run.last + 1) * slot - BRACKET_SOLID_INSET;
    line += `${index === 0 ? '' : `M${px(start)} ${BRACKET_LINE_Y}`}H${px(end)}`;
    if (index > 0) dots += `M${px((runs[index - 1].last + 1) * slot + BRACKET_DOTS_START)} ${BRACKET_LINE_Y}H${px(run.first * slot - BRACKET_DOTS_END)}`;
  });
  line += `V${BRACKET_LINE_Y + BRACKET_TICK}`;
  // The label's outline cuts the line around it, so the label needs no measuring to leave its gaps.
  return `<g class="bracket"><path class="bracket-line" d="${line}"/>${dots ? `<path class="bracket-dots" d="${dots}"/>` : ''}` +
    `<text class="bracket-label" x="${px(left + BRACKET_LABEL_LEAD)}" y="${BRACKET_LINE_Y + BRACKET_LABEL_BASELINE}" data-home-x="${px(left + BRACKET_LABEL_LEAD)}" data-right-x="${px(right)}">${escapeHtml(label)}</text></g>`;
}

// When the chart scrolls sideways the label follows the visible left edge, so it can be read wherever the bracket is in view; it never
// goes past the bracket's last tick. The chart starts on the newest seasons, so the label is often away from its home.
function keepBracketLabelInView(scroller) {
  const label = scroller.querySelector('.bracket-label');
  const home = Number(label.dataset.homeX);
  const farthest = Number(label.dataset.rightX) - BRACKET_LABEL_LEAD - label.getComputedTextLength();
  const place = () => label.setAttribute('x', px(Math.min(Math.max(home, scroller.scrollLeft + BRACKET_LABEL_VIEW_INSET), Math.max(home, farthest))));
  place();
  scroller.addEventListener('scroll', place);
}

// ---------- standing boxes ----------
// Where the plot starts when a bracket stands over it, measured from the top of the drawing. The band's lower part is empty, so the plot
// starts as high as the highest thing under the bracket (a value label above its marker, a whisker, an outlier dot) allows while it still
// keeps BRACKET_CLEARANCE from the bracket's ticks. Usually that is the plot's start without a bracket (PLOT_TOP), so the band costs the
// plot nothing; with a label that high it is lower, but never lower than the band plus PLOT_TOP.
// A value `up` (0 to 1) of the way up the plot is drawn at y = top * up + plotBottom * (1 - up). Solving "that y, less the thing's reach,
// is at least bracketBottom + BRACKET_CLEARANCE" for `top` gives the start each thing needs; the plot takes the largest.
function plotTopUnderBracket(entries, domain, drawingHeight) {
  const runs = countedRuns(entries);
  const underBracket = entries.slice(runs[0].first, runs[runs.length - 1].last + 1);
  const plotBottom = drawingHeight - PLOT_BOTTOM;
  const bracketBottom = BRACKET_LINE_Y + BRACKET_TICK;
  let top = PLOT_TOP;
  const keepClear = (value, reach) => {
    const up = (value - domain.min) / (domain.max - domain.min);
    top = Math.max(top, (bracketBottom + BRACKET_CLEARANCE + reach - plotBottom * (1 - up)) / up);
  };
  for (const { box, marker } of underBracket) {
    if (marker) keepClear(marker.value, LABEL_REACH);
    if (box) {
      keepClear(box.hi, 0);
      // a dot beyond the top is drawn as an arrow at the top; one beyond the bottom is far from the bracket
      box.out.filter((value) => value >= domain.min).forEach((value) => keepClear(Math.min(value, domain.max), OUTLIER_RADIUS));
    }
  }
  return Math.min(top, BRACKET_BAND + PLOT_TOP);
}

function standingBoxHtml(box, centerX, y, boxWidth, live) {
  return `<path class="bx-wh" d="M${centerX} ${px(y(box.hi))}V${px(y(box.q3))}M${centerX} ${px(y(box.q1))}V${px(y(box.lo))}"/>` +
    `<rect class="bx-box${live ? ' bx-live' : ''}" x="${px(centerX - boxWidth / 2)}" y="${px(y(box.q3))}" width="${px(boxWidth)}" height="${px(Math.max(1, y(box.q1) - y(box.q3)))}"/>` +
    `<line class="bx-med" x1="${px(centerX - boxWidth / 2)}" x2="${px(centerX + boxWidth / 2)}" y1="${px(y(box.med))}" y2="${px(y(box.med))}"/>`;
}

function standingOutliersHtml(box, centerX, y, domain) {
  return box.out.map((value) => {
    if (value <= domain.max && value >= domain.min) return `<circle class="bx-out" cx="${px(centerX)}" cy="${px(y(value))}" r="${OUTLIER_RADIUS}"/>`;
    const above = value > domain.max;
    const edgeY = y(above ? domain.max : domain.min);
    const tipDirection = above ? 5 : -5;
    return edgeArrowHtml([[centerX - 3, edgeY + tipDirection], [centerX + 3, edgeY + tipDirection], [centerX, edgeY]]);
  }).join('');
}

// The marker with its value and rank above it, always on the same side of the line (above the marker): since every label is
// narrower than its season's column, no label meets another label or another season's marker.
function standingMarkerHtml(entry, centerX, markerY, column) {
  const { marker } = entry;
  const hasNumber = marker.number !== null;
  return `<g class="pt" data-season="${entry.season}"><circle class="mk" cx="${px(centerX)}" cy="${px(markerY)}" r="${markerRadius(entry)}"/>` +
    valueLabelSvg(centerX, markerY - (hasNumber ? VALUE_RISE : VALUE_ONLY_RISE), marker, column, 'middle') +
    (hasNumber ? rankLabelSvg(centerX, markerY - RANK_RISE, marker, 'middle') : '') + '</g>';
}

// Keeps every second tick (the zero line is always kept: ticks are whole multiples of the step), so a short chart has fewer gridlines.
// Only while at least three gridlines remain: with fewer the scale can no longer be read, so the axis keeps all of them.
function everyOtherTick(axis) {
  const thinned = axis.ticks.filter((tick) => Math.round(tick / axis.step) % 2 === 0);
  return thinned.length >= 3 ? { ticks: thinned, step: axis.step * 2 } : axis;
}

// Returns the markup and the width of one season's column (the caller snaps the scrolling to whole columns).
// `height` is the drawing including the room for the labels above and under the boxes; the bracket's band (when `bracketLabel` is given) comes on top.
function standingChart(entries, domain, column, width, height, bracketLabel) {
  const count = entries.length;
  const widestLabel = Math.max(2, ...entries.map(({ marker }) => (marker ? formatValue(marker.value, column).length : 2)));
  const minSlot = Math.max(MIN_SLOT, widestLabel * 6 + 14);
  const available = width - AXIS_WIDTH - RIGHT_PADDING;
  let slot = Math.min(MAX_SLOT, Math.max(minSlot, available / count));
  // When the seasons do not all fit, stretch the slots so a whole number of them fills the view: the first visible season is never cut in half.
  if (slot * count > available + 0.5) slot = available / Math.floor(available / slot);

  const bandHeight = bracketLabel ? BRACKET_BAND : 0;
  const drawingHeight = bandHeight + height;
  const plotTop = bracketLabel ? plotTopUnderBracket(entries, domain, drawingHeight) : PLOT_TOP;
  const plotHeight = drawingHeight - plotTop - PLOT_BOTTOM;
  const axis = height < COMFORTABLE_CHART_HEIGHT ? everyOtherTick(domain) : domain;
  const y = (value) => plotTop + plotHeight * (1 - (value - domain.min) / (domain.max - domain.min));
  const boxWidth = Math.min(BOX_WIDTH_MAX, slot * BOX_WIDTH_SHARE);

  const axisLabels = axis.ticks.map((tick) => `<text class="ax" x="${AXIS_WIDTH - 6}" y="${px(y(tick) + 3)}" text-anchor="end">${tickLabel(tick, axis.step, column)}</text>`).join('');
  let seasons = axis.ticks.map((tick) => `<line class="grid${tick === 0 ? ' zero' : ''}" x1="0" x2="${slot * count}" y1="${px(y(tick))}" y2="${px(y(tick))}"/>`).join('');
  const points = [];
  let markers = '';
  entries.forEach((entry, index) => {
    const centerX = index * slot + slot / 2;
    seasons += slotOpen(entry, column, index * slot, 0, slot, drawingHeight);
    if (entry.box) seasons += standingBoxHtml(entry.box, centerX, y, boxWidth, entry.live) + standingOutliersHtml(entry.box, centerX, y, domain);
    seasons += `<text class="${seasonLabelClasses(entry)}" x="${px(centerX)}" y="${drawingHeight - PLOT_BOTTOM_LABEL_RISE}" text-anchor="middle">${entry.season.slice(2)}</text>`;
    // "in progress" is wider than a slot, so it ends at the slot's right edge and runs left over empty space (it is always the newest season)
    if (entry.live) seasons += `<text class="live" x="${px((index + 1) * slot - 1)}" y="${drawingHeight - PLOT_BOTTOM_LIVE_RISE}" text-anchor="end">${IN_PROGRESS_LABEL}</text>`;
    seasons += '</g>';
    points.push(entry.marker ? [centerX, y(entry.marker.value)] : null);
    if (entry.marker) markers += standingMarkerHtml(entry, centerX, y(entry.marker.value), column);
  });
  seasons += playerLineHtml(points) + `<g class="marks">${markers}</g>`;
  if (bracketLabel) seasons += standingBracketHtml(countedRuns(entries), slot, bracketLabel.full);

  const html = `<div class="cv"><svg class="chart cv-axis" width="${AXIS_WIDTH}" height="${drawingHeight}" aria-hidden="true">${axisLabels}</svg>` +
    `<div class="cv-scroll" tabindex="0" aria-label="Box plots by season (scrolls sideways)"><svg class="chart" width="${px(slot * count + RIGHT_PADDING)}" height="${drawingHeight}" role="img" aria-label="Box plot of ${escapeHtml(columnLabel(column))} for each season">${seasons}</svg></div></div>` +
    '<p class="c-hint" hidden></p>';
  return { html, slot };
}

// Starts on the newest seasons, and after a scroll settles on a whole season, so no season is ever cut in half.
function settleScrolling(plot, slot, count) {
  const scroller = plot.querySelector('.cv-scroll');
  scroller.scrollLeft = scroller.scrollWidth;
  if (scroller.scrollWidth <= scroller.clientWidth + 1) return;
  let snapTimer;
  scroller.addEventListener('scroll', () => {
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => scroller.scrollTo({ left: Math.round(scroller.scrollLeft / slot) * slot, behavior: 'smooth' }), SNAP_DELAY_MS);
  });
  const hint = plot.querySelector('.c-hint');
  hint.hidden = false;
  hint.textContent = `Showing the latest ${Math.round(scroller.clientWidth / slot)} of ${count} seasons. Swipe or scroll sideways for earlier seasons.`;
}

// ---------- rows (phone) ----------
function rowBoxHtml(box, centerY, x, domain, live) {
  let html = `<path class="bx-wh" d="M${px(x(box.lo))} ${centerY}H${px(x(box.q1))}M${px(x(box.q3))} ${centerY}H${px(x(box.hi))}"/>` +
    `<rect class="bx-box${live ? ' bx-live' : ''}" x="${px(x(box.q1))}" y="${centerY - ROW_BOX_HEIGHT / 2}" width="${px(Math.max(1, x(box.q3) - x(box.q1)))}" height="${ROW_BOX_HEIGHT}"/>` +
    `<line class="bx-med" x1="${px(x(box.med))}" x2="${px(x(box.med))}" y1="${centerY - ROW_BOX_HEIGHT / 2}" y2="${centerY + ROW_BOX_HEIGHT / 2}"/>`;
  for (const value of box.out) {
    if (value <= domain.max && value >= domain.min) {
      html += `<circle class="bx-out" cx="${px(x(value))}" cy="${centerY}" r="${OUTLIER_RADIUS}"/>`;
    } else {
      const above = value > domain.max;
      const edgeX = x(above ? domain.max : domain.min);
      const tipDirection = above ? -5 : 5;
      html += edgeArrowHtml([[edgeX, centerY], [edgeX + tipDirection, centerY - 3], [edgeX + tipDirection, centerY + 3]]);
    }
  }
  return html;
}

// A row's marker on the plot, and its value and rank at the row's end (the same labels as the standing boxes, side by side).
function rowMarkerHtml(entry, centerX, centerY, column, valueX, rankX) {
  const { marker } = entry;
  const baselineY = centerY + 3.4;
  return `<g class="pt" data-season="${entry.season}"><circle class="mk" cx="${px(centerX)}" cy="${px(centerY)}" r="${markerRadius(entry)}"/>` +
    valueLabelSvg(valueX, baselineY, marker, column, 'end') +
    (marker.number !== null ? rankLabelSvg(rankX, baselineY, marker, 'end') : '') + '</g>';
}

// The Best X bracket on rows: a vertical line at `lineX` with ticks pointing left at its two ends, dots beside a skipped season, and the
// label turned to read upward, centred on the longest solid run. Rows run newest first, so a run's `first` is its top. The label's text is
// chosen after drawing, when it can be measured (see fitRowBracketLabel); the run's length is kept on it for that.
function rowBracketHtml(runs, labels, lineX) {
  const tickX = lineX - ROW_BRACKET_TICK;
  const lastRun = runs.length - 1;
  let line = '';
  let dots = '';
  let longest = { length: 0 };
  runs.forEach((run, index) => {
    const top = run.first * ROW_HEIGHT + (index === 0 ? ROW_BRACKET_END_INSET : ROW_BRACKET_RUN_INSET);
    const bottom = (run.last + 1) * ROW_HEIGHT - (index === lastRun ? ROW_BRACKET_END_INSET : ROW_BRACKET_RUN_INSET);
    const start = index === 0 ? `M${px(tickX)} ${top}H${px(lineX)}` : `M${px(lineX)} ${top}`;   // the first run begins with its tick
    const end = index === lastRun ? `H${px(tickX)}` : '';                                         // the last one ends with its tick
    line += `${start}V${bottom}${end}`;
    if (index > 0) dots += `M${px(lineX)} ${(runs[index - 1].last + 1) * ROW_HEIGHT + ROW_BRACKET_DOTS_INSET}V${run.first * ROW_HEIGHT - ROW_BRACKET_DOTS_INSET}`;
    if (bottom - top > longest.length) longest = { length: bottom - top, middle: (top + bottom) / 2 };
  });
  return `<g class="bracket"><path class="bracket-line" d="${line}"/>${dots ? `<path class="bracket-dots" d="${dots}"/>` : ''}` +
    `<text class="bracket-label on-rows" transform="translate(${px(lineX + ROW_BRACKET_LABEL_OFFSET)} ${px(longest.middle)}) rotate(-90)" text-anchor="middle" ` +
    `data-run-length="${longest.length}" data-full="${escapeHtml(labels.full)}" data-short="${escapeHtml(labels.short)}">${escapeHtml(labels.full)}</text></g>`;
}

// The longest label that fits the bracket's longest solid run with ROW_BRACKET_LABEL_SPARE to spare at each end: the full one, else the
// short one, else none (the card's kicker says the same). Needs the drawing in the page, to measure the text.
function fitRowBracketLabel(plot) {
  const label = plot.querySelector('.bracket-label');
  const room = Number(label.dataset.runLength) - 2 * ROW_BRACKET_LABEL_SPARE;
  for (const text of [label.dataset.full, label.dataset.short]) {
    label.textContent = text;
    if (label.getComputedTextLength() <= room) return;
  }
  label.remove();
}

function rowChart(entries, domain, column, mode, width, bracketLabels) {
  const newestFirst = entries.slice().reverse();   // like the table
  const rankX = width - ROW_END_MARGIN;
  const valueX = rankX - ROW_RANK_WIDTH - ROW_GAP;
  const plotLeft = ROW_LABEL_WIDTH;
  const plotRight = Math.max(plotLeft + ROW_PLOT_MIN_WIDTH, valueX - ROW_VALUE_WIDTH - (bracketLabels ? ROW_BRACKET_STRIP : ROW_PLOT_GAP));
  const x = (value) => plotLeft + (plotRight - plotLeft) * (value - domain.min) / (domain.max - domain.min);
  const height = newestFirst.length * ROW_HEIGHT;

  const columnHeads = `<text class="ax" x="${valueX}" y="12" text-anchor="end">Value</text>` +
    (column.rank === 'none' ? '' : `<text class="ax" x="${rankX}" y="12" text-anchor="end">${mode === 'percentile' ? 'Pctl' : 'Rank'}</text>`);
  const axis = `<svg class="chart ch-axis" width="${width}" height="20" aria-hidden="true">` +
    domain.ticks.map((tick) => `<text class="ax" x="${px(x(tick))}" y="12" text-anchor="middle">${tickLabel(tick, domain.step, column)}</text>`).join('') +
    `${columnHeads}<line class="grid rule" x1="0" x2="${width}" y1="19.5" y2="19.5"/></svg>`;

  let rows = domain.ticks.map((tick) => `<line class="grid${tick === 0 ? ' zero' : ''}" x1="${px(x(tick))}" x2="${px(x(tick))}" y1="0" y2="${height}"/>`).join('');
  const points = [];
  let markers = '';
  newestFirst.forEach((entry, index) => {
    const centerY = index * ROW_HEIGHT + ROW_HEIGHT / 2;
    const live = entry.live ? `<tspan class="live" dx="5">${IN_PROGRESS_LABEL}</tspan>` : '';
    rows += slotOpen(entry, column, 0, index * ROW_HEIGHT, width, ROW_HEIGHT);
    rows += `<text class="${seasonLabelClasses(entry)}" x="2" y="${px(centerY + 3.4)}">${entry.season.slice(2)}${live}</text>`;
    if (entry.box) rows += rowBoxHtml(entry.box, centerY, x, domain, entry.live);
    if (!entry.marker) rows += `<text class="gap" x="${valueX}" y="${px(centerY + 3.6)}" text-anchor="end">&ndash;</text>`;
    rows += '</g>';
    points.push(entry.marker ? [x(entry.marker.value), centerY] : null);
    if (entry.marker) markers += rowMarkerHtml(entry, x(entry.marker.value), centerY, column, valueX, rankX);
  });
  rows += playerLineHtml(points) + `<g class="marks">${markers}</g>`;
  if (bracketLabels) rows += rowBracketHtml(countedRuns(newestFirst), bracketLabels, plotRight + ROW_BRACKET_PLOT_GAP + ROW_BRACKET_TICK);
  return `<div class="ch-scroll">${axis}<svg class="chart" width="${width}" height="${height}" role="img" aria-label="Box plot of ${escapeHtml(columnLabel(column))} for each season">${rows}</svg></div>`;
}

// ---------- drawing ----------
// Draws the chart into `plot`: the standing boxes at `height` pixels, or the rows (as tall as their seasons) when `phone`.
// Returns false (and draws nothing) when no season has any value for the column. `bracketLabel` is the Best X bracket's text ({ full, short }), or null.
export function drawBoxChart(plot, entries, column, { mode, phone, height, bracketLabel }) {
  const domain = chartDomain(entries);
  if (!domain) return false;

  // A scrollbar that appears once the chart is drawn takes width: draw again at the width that is really left.
  const drawAt = (width) => {
    if (phone) {
      plot.innerHTML = rowChart(entries, domain, column, mode, width, bracketLabel);
      if (bracketLabel) fitRowBracketLabel(plot);
      return plot.querySelector('.ch-scroll').clientWidth;
    }
    const { html, slot } = standingChart(entries, domain, column, width, height, bracketLabel);
    plot.innerHTML = html;
    settleScrolling(plot, slot, entries.length);
    if (bracketLabel) keepBracketLabelInView(plot.querySelector('.cv-scroll'));
    return Math.floor(plot.clientWidth);
  };
  const width = Math.floor(plot.clientWidth) || FALLBACK_WIDTH;
  const room = drawAt(width);
  if (room && room < width) drawAt(room);
  return true;
}

// The glossary says "0 is league average" (or "0 is average", "0 = league average") in the entries of columns that are centered on the
// league: only those get that clause in the subtitle.
const ZERO_IS_AVERAGE = /\b0 (?:is|=) (?:league )?average/i;

function glossaryCentersOnZero(entry) {
  return [entry.tooltip, entry.glossary, entry.how_to_read].some((text) => ZERO_IS_AVERAGE.test(text ?? ''));
}

// The sentence under the chart's title. `glossaryEntry` is the column's entry in the glossary file. The last clause is left
// out for a column without a rank direction, which has no rank number by its values. On a phone the chart runs in rows and the
// number sits to the right of the value instead of under it.
export function chartSubtitle({ playerName, column, glossaryEntry, mode, phone }) {
  const league = `Each box is every player above the minutes floor that season${glossaryCentersOnZero(glossaryEntry) ? '; 0 is league average' : ''}.`;
  const line = `The orange line is ${escapeHtml(playerName)}`;
  if (column.rank === 'none') return `${league} ${line}.`;
  return `${league} ${line}; the number ${phone ? 'next to' : 'under'} each value is the player's ${mode === 'percentile' ? 'percentile' : 'rank'} that season.`;
}

// The chart section's frame: the title, the sentence under it, and the places of the drawing and of the key. `endOfHeadHtml` is what
// stands at the end of the title's row: the card's Hide chart button (the picture of the card has none).
export function chartSectionHtml(column, subtitle, endOfHeadHtml) {
  return `<div class="c-head"><h3>${escapeHtml(columnLabel(column))}, season by season</h3><p class="c-sub">${subtitle}</p>${endOfHeadHtml}</div>` +
    '<div class="c-plot" id="tile-plot"></div><div class="c-key" id="tile-key"></div>';
}

function keyIcon(shapes) {
  return `<svg viewBox="0 0 16 16" aria-hidden="true" class="chart">${shapes}</svg>`;
}

// What the shapes mean. `noRank` and `noLeagueSeasons` add a line when they apply.
export function chartKeyHtml({ noRank, noLeagueSeasons }) {
  return [
    `<span>${keyIcon('<rect class="bx-box" x="4" y="4" width="8" height="8"/><line class="bx-med" x1="4" x2="12" y1="8" y2="8"/>')}Box: middle half of players, line = median</span>`,
    `<span>${keyIcon('<path class="bx-wh" d="M8 1V15"/>')}Whiskers: 1.5&times;IQR</span>`,
    `<span>${keyIcon(`<circle class="bx-out" cx="8" cy="8" r="${OUTLIER_RADIUS}"/>`)}Dots: outliers</span>`,
    `<span>${keyIcon(`<line class="pl" x1="0" x2="16" y1="8" y2="8"/><circle class="mk" cx="8" cy="8" r="${MARKER_RADIUS}"/>`)}This player: the line joins the seasons</span>`,
    `<span>${keyIcon('<rect class="bx-box bx-live" x="3" y="4" width="10" height="8"/>')}Dashed: season in progress</span>`,
    `<span>${keyIcon('<rect class="bx-box" x="3" y="4" width="10" height="8"/>')}Box without a marker: below the minutes floor</span>`,
    noRank ? '<span>No rank for this column: value only</span>' : '',
    noLeagueSeasons ? `<span>${noLeagueSeasons.count} of ${noLeagueSeasons.of} seasons have no league data for this column</span>` : '',
  ].join('');
}
