// The Standouts chart: the three Impact Aggregates as lines over every season of the player's regular-season or playoffs seasons, drawn as
// one hand-made SVG with the box chart's classes. Values are printed for one season at a time in a "flag" over the drawing: at rest the
// season in progress (or the player's peak), under the mouse the season it is over, after a tap on a touch screen the season tapped.
//
//   seasons: from standouts-season.js impactSeasons (oldest first)
import { formatValue } from './format.js?v=f8d61f84e1';
import { escapeHtml } from './text.js?v=f8d61f84e1';
import { AVERAGE_PLAYER_LABEL, IMPACT_LINES, NO_QUALIFYING_MINUTES, PEAK_WORD } from './standouts-copy.js?v=f8d61f84e1';

const MINUS = '−';
const AXIS_WIDTH = 26;                 // room left of the drawing for the value ticks
const LINE_END_ROOM = 62;              // right of the last season, for the line-end labels
const LINE_END_ROOM_PHONE = 58;        // a little less on a phone
const FLAG_ROOM = 28;                  // above the drawing, for the flag
const LANE_OVERSHOOT = 6;              // the chosen season's lane starts this far above the drawing
const BOTTOM_ROOM = 20;                // under the drawing: season labels
const BOTTOM_ROOM_WITH_LIVE = 30;      // the same with the "in progress" line under them
const SEASON_LABEL_ROOM = 21;          // the least distance between two season labels' centres
const LINE_END_GAP = 11;               // the least distance between two line-end labels
const MARKER_RADIUS = [4.2, 3.4, 3.4]; // Impact, O-Impact, D-Impact
const DOT_RADIUS = 2.2;
const MIN_FLAG_ROOM = 20;              // how far the flag may reach over the value ticks

const endYear = (season) => `’${season.slice(-2)}`;   // ’26 for 2025-26, as Best X writes seasons

// About four round tick values between `min` and `max`.
function niceTicks(min, max) {
  const rough = (max - min) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normal = rough / magnitude;
  const step = (normal < 1.5 ? 1 : normal < 3 ? 2 : normal < 7 ? 5 : 10) * magnitude;
  const ticks = [];
  for (let tick = Math.ceil(min / step - 1e-9) * step; tick <= max + 1e-9; tick += step) ticks.push(+tick.toFixed(10));
  return ticks;
}

const tickText = (tick) => (tick < 0 ? MINUS : '') + Math.abs(tick).toLocaleString('en-US', { maximumFractionDigits: 1 });

// Labels in one column, kept at least `gap` apart and inside [top, bottom], each as near its own point as that allows. Adds `labelY`.
function spreadLabels(items, gap, top, bottom) {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  sorted.forEach((item, index) => { item.labelY = Math.max(item.y, index ? sorted[index - 1].labelY + gap : top); });
  for (let index = sorted.length - 1; index >= 0; index--) {
    const limit = index === sorted.length - 1 ? bottom : sorted[index + 1].labelY - gap;
    if (sorted[index].labelY > limit) sorted[index].labelY = limit;
  }
}

// The seasons that get a label under the drawing, as indexes: the chosen season first (the lists' season is always named), then the season
// in progress, the newest and the oldest, then as many others as fit without touching, newest first.
function labelledSeasons(seasons, chosenIndex, x) {
  const labelled = [];
  const fits = (index) => labelled.every((other) => Math.abs(x(index) - x(other)) >= SEASON_LABEL_ROOM);
  const liveIndex = seasons.findIndex((entry) => entry.live);
  for (const index of [chosenIndex, liveIndex, seasons.length - 1, 0]) {
    if (index >= 0 && !labelled.includes(index) && fits(index)) labelled.push(index);
  }
  for (let index = seasons.length - 1; index >= 0; index--) {
    if (!labelled.includes(index) && fits(index)) labelled.push(index);
  }
  return labelled;
}

function pointsText(points) {
  return points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

// One line's SVG: a polyline for each run of seasons with a value, a dot for a lone season, and the step into the season in progress faint.
function lineSvg(seasons, lineIndex, geometry) {
  let svg = '';
  let run = [];
  const flushRun = () => {
    const settled = run.filter((point) => !point.live);   // the season in progress is always the newest, so it can only end a run
    // A lone settled season is a dot even when the faint step into the season in progress starts from it.
    if (settled.length === 1) svg += `<circle class="so-dot so-d${lineIndex + 1}" cx="${settled[0].x.toFixed(1)}" cy="${settled[0].y.toFixed(1)}" r="${DOT_RADIUS}"/>`;
    if (settled.length > 1) svg += `<polyline class="so-l so-l${lineIndex + 1}" points="${pointsText(settled)}"/>`;
    if (run.length > 1 && run[run.length - 1].live) svg += `<polyline class="so-l so-l${lineIndex + 1} so-live-step" points="${pointsText(run.slice(-2))}"/>`;
    run = [];
  };
  seasons.forEach((entry, index) => {
    const value = entry.values?.[lineIndex] ?? null;
    if (value === null) { flushRun(); return; }
    run.push({ x: geometry.x(index), y: geometry.y(value), live: entry.live });
  });
  flushRun();
  return svg;
}

// Where each line ends (its newest season with a value), for the labels right of the drawing.
function lineEnds(seasons, geometry) {
  return IMPACT_LINES.map((line, lineIndex) => {
    for (let index = seasons.length - 1; index >= 0; index--) {
      const value = seasons[index].values?.[lineIndex] ?? null;
      if (value !== null) return { lineIndex, shortName: line.shortName, x: geometry.x(index), y: geometry.y(value) };
    }
    return null;
  }).filter(Boolean);
}

// The axes, the lane of the chosen season, the lines and their end labels: everything except the flag.
function drawingSvg(seasons, chosenIndex, geometry) {
  const { width, height, top, plotBottom, slot, x, y } = geometry;
  const hasLive = seasons.some((entry) => entry.live);
  let svg = '';
  if (chosenIndex >= 0) {
    svg += `<rect class="so-lane" x="${(x(chosenIndex) - slot / 2).toFixed(1)}" y="${top - LANE_OVERSHOOT}" width="${slot.toFixed(1)}" height="${(plotBottom - top + LANE_OVERSHOOT + 2).toFixed(1)}"/>`;
  }
  for (const tick of niceTicks(geometry.min, geometry.max)) {
    svg += `<line class="grid${tick === 0 ? ' zero' : ''}" x1="${AXIS_WIDTH}" x2="${width - geometry.endRoom + 6}" y1="${y(tick).toFixed(1)}" y2="${y(tick).toFixed(1)}"/>`;
    svg += `<text class="ax" x="${AXIS_WIDTH - 5}" y="${(y(tick) + 3.4).toFixed(1)}" text-anchor="end">${tickText(tick)}</text>`;
  }
  svg += `<text class="so-zero-note" x="${AXIS_WIDTH + 4}" y="${(y(0) - 4).toFixed(1)}">${AVERAGE_PLAYER_LABEL}</text>`;

  const labelled = labelledSeasons(seasons, chosenIndex, x);
  seasons.forEach((entry, index) => {
    if (labelled.includes(index)) {
      const classes = `ax${entry.live ? ' now' : ''}${index === chosenIndex ? ' so-chosen' : ''}${entry.values ? '' : ' so-missing'}`;
      svg += `<text class="${classes}" x="${x(index).toFixed(1)}" y="${height - (hasLive ? 17 : 6)}" text-anchor="middle">${endYear(entry.season)}</text>`;
    }
    if (entry.live) {
      // Under its own label; when the season gave its label way to the chosen season next to it, the line names it, so that "in progress"
      // never reads as the chosen season's.
      const named = labelled.includes(index);
      const words = named ? 'in progress' : `${endYear(entry.season)} in progress`;
      const centred = x(index) + (named ? 26 : 38) <= width;   // else the line ends at the drawing's right edge
      svg += `<text class="live" x="${(centred ? x(index) : width - 1).toFixed(1)}" y="${height - 5}" text-anchor="${centred ? 'middle' : 'end'}">${words}</text>`;
    }
  });

  for (const lineIndex of [2, 1, 0]) svg += lineSvg(seasons, lineIndex, geometry);   // Impact is drawn last, on top

  const ends = lineEnds(seasons, geometry);
  spreadLabels(ends, LINE_END_GAP, top, plotBottom);
  for (const end of ends) {
    if (Math.abs(end.labelY - end.y) > 2.5) svg += `<path class="so-leader" d="M${(end.x + 4).toFixed(1)} ${end.y.toFixed(1)}L${(end.x + 8).toFixed(1)} ${end.labelY.toFixed(1)}"/>`;
    svg += `<text class="so-end so-v${end.lineIndex + 1} lab" x="${(end.x + 9).toFixed(1)}" y="${(end.labelY + 3.5).toFixed(1)}">${end.shortName}</text>`;
  }
  return svg;
}

// Draws the chart into `plot` and returns { showSeason(index), showRest() }.
//   options: { chosenSeason, rest: { index, isPeak } (from restingSeason), width, height, phone, columnsByKey }
export function drawImpactChart(plot, seasons, options) {
  const { chosenSeason, rest, width, height, phone, columnsByKey } = options;
  const endRoom = phone ? LINE_END_ROOM_PHONE : LINE_END_ROOM;
  const bottomRoom = seasons.some((entry) => entry.live) ? BOTTOM_ROOM_WITH_LIVE : BOTTOM_ROOM;
  const top = FLAG_ROOM;
  const plotBottom = height - bottomRoom;
  const slot = (width - AXIS_WIDTH - endRoom) / seasons.length;
  const values = seasons.flatMap((entry) => entry.values ?? []);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const padding = (high - low) * 0.08 || 1;
  const min = low - padding;
  const max = high + padding;
  const geometry = {
    width, height, top, plotBottom, slot, min, max, endRoom,
    x: (index) => AXIS_WIDTH + slot * (index + 0.5),
    y: (value) => top + (plotBottom - top) * (1 - (value - min) / (max - min)),
  };
  const chosenIndex = seasons.findIndex((entry) => entry.season === chosenSeason);

  plot.innerHTML = `<svg class="chart so-svg" width="${width}" height="${height}" role="img" aria-label="Impact, O-Impact and D-Impact Aggregate for each season">` +
    `${drawingSvg(seasons, chosenIndex, geometry)}<g class="so-flag"></g></svg>`;
  const svgElement = plot.querySelector('svg');
  const flagLayer = svgElement.querySelector('.so-flag');

  // One flag at a time: a dotted guide down the season, a marker on each line, and one line over the drawing with the season and its
  // values. A season with no row says so, so the previous season's values never stay up over it.
  function showSeason(index, isPeak = false) {
    const entry = seasons[index];
    const shown = IMPACT_LINES.map((line, lineIndex) => ({ line, lineIndex, value: entry.values?.[lineIndex] ?? null })).filter((item) => item.value !== null);
    const topY = shown.length ? Math.min(...shown.map((item) => geometry.y(item.value))) : plotBottom;
    const centre = geometry.x(index).toFixed(1);
    let svg = `<line class="so-guide" x1="${centre}" x2="${centre}" y1="${top - LANE_OVERSHOOT}" y2="${(topY - 6).toFixed(1)}"/>`;
    for (const { lineIndex, value } of shown) {
      svg += `<circle class="so-mk so-m${lineIndex + 1}${entry.live ? ' so-mk-live' : ''}" cx="${centre}" cy="${geometry.y(value).toFixed(1)}" r="${MARKER_RADIUS[lineIndex]}"/>`;
    }
    const seasonText = `${isPeak ? `${PEAK_WORD} ` : ''}${endYear(entry.season)}`;
    const parts = [`<tspan class="so-flag-season">${seasonText}</tspan>`];
    for (const { line, lineIndex, value } of shown) {
      parts.push(`<tspan class="so-v${lineIndex + 1}">${escapeHtml(formatValue(value, columnsByKey.get(line.key)))}</tspan>`);
    }
    if (!shown.length) parts.push(`<tspan class="so-flag-none">${NO_QUALIFYING_MINUTES}</tspan>`);
    svg += `<text class="so-flag-text lab" y="12" text-anchor="middle">${parts.join('<tspan> </tspan>')}</text>`;
    flagLayer.innerHTML = svg;
    const text = flagLayer.querySelector('text');
    const halfWidth = text.getComputedTextLength() / 2;
    text.setAttribute('x', Math.min(Math.max(geometry.x(index), AXIS_WIDTH + halfWidth - MIN_FLAG_ROOM), width - halfWidth - 1).toFixed(1));
  }

  const showRest = () => showSeason(rest.index, rest.isPeak);
  const seasonAt = (clientX) => Math.max(0, Math.min(seasons.length - 1, Math.floor((clientX - svgElement.getBoundingClientRect().left - AXIS_WIDTH) / slot)));
  svgElement.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse') showSeason(seasonAt(event.clientX)); });
  svgElement.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') showRest(); });
  svgElement.addEventListener('pointerdown', (event) => { if (event.pointerType !== 'mouse') showSeason(seasonAt(event.clientX)); });
  showRest();
  return { showRest, contains: (node) => plot.contains(node) };
}
