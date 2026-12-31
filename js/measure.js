// Column widths for the stats table and for the player card's seasons table (the card uses the desktop rule below; on phones it keeps its own
// automatic widths).
//
// Desktop window: every width is measured, nothing is guessed. A column is as wide as its widest value plus its number slot, or as its
// header needs, whichever is larger. Headers are measured from the real header markup (table.js) in a hidden copy of a header cell, so the
// name, the sort triangle and the "i" button take exactly the room they take when drawn (a funnel column's "i" is on the second line, so
// its name line has none, but the column keeps room for its two icons). The rule that turns those measurements into
// widths (one-line headers when there is room, a table that fills the box, then tighter spacing, then a sideways scroll) is in width-rule.js.
//
// Phone: unchanged from before the rule existed. The Player column has a fixed width, every other column is as wide as its widest value
// plus number or its header name on two lines (the "i" button sits below the name), and the table scrolls sideways.
import { bannerGroups, cellText, hasFunnel, headerContentHtml, headerPieces } from './table.js?v=ed8fd9ae50';
import { decideWidths } from './width-rule.js?v=ed8fd9ae50';
import { escapeHtml } from './text.js?v=ed8fd9ae50';

const CANDIDATE_TEXT_LIMIT = 10;   // text columns: only the longest few strings can be the widest
const SAFETY_PIXELS = 1;           // absorbs sub-pixel rounding
const MIN_CONTENT_WIDTH = 12;      // a column never shrinks below this much room for its content
const MAX_RANK_DIGITS = 4;         // keep in step with the d1..d4 rules in css/site.css
const NO_HOVER = window.matchMedia('(hover: none)');   // keep in step with the @media (hover: none) rule in css/site.css
const MEASURING_INFO_BUTTON = '<button type="button" class="info" tabindex="-1">i</button>';

// The spacing steps, roomiest first. The table is drawn at the first step whose widths fit (see width-rule.js). Each step sets the table's
// custom properties of the same meaning (css/tokens.css): padding left and right of a cell, padding above and below, the left padding of
// the first column of a group, the space before a rank number and before a percentile chip, and the chip's side padding. The last step
// is the spacing the table had before the rule, and is what phones keep. `contentWidthColumns`: Player and the context columns are as
// wide as their content, instead of the roomy fixed widths below.
const STEPS = [
  { number: 1, padLeft: 4, padRight: 8, padY: 4, gutter: 22, rankGap: 4, chipGap: 4, chipPad: 2, contentWidthColumns: false },
  { number: 2, padLeft: 3, padRight: 5, padY: 4, gutter: 16, rankGap: 4, chipGap: 4, chipPad: 2, contentWidthColumns: false },
  { number: 3, padLeft: 3, padRight: 5, padY: 4, gutter: 16, rankGap: 3, chipGap: 3, chipPad: 2, contentWidthColumns: true },
  { number: 4, padLeft: 2, padRight: 4, padY: 3, gutter: 10, rankGap: 3, chipGap: 2, chipPad: 1, contentWidthColumns: true },
  { number: 5, padLeft: 2, padRight: 2, padY: 3, gutter: 2, rankGap: 2, chipGap: 1, chipPad: 1, contentWidthColumns: true },
];
const STEP_PROPERTIES = {
  '--table-pad-left': 'padLeft', '--table-pad-right': 'padRight', '--table-pad-y': 'padY', '--table-gutter': 'gutter',
  '--rank-gap': 'rankGap', '--chip-gap': 'chipGap', '--chip-pad': 'chipPad',
};
// Widths of Player and the context columns at the steps that keep them fixed (padding included); a column whose own content is wider wins.
const ROOMY_WIDTHS = { Player: 190, Team: 46, Pos: 40, Age: 42, GP: 36, MP: 48 };

function cssPixels(tokenName) {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(tokenName));
}

// ---------- measuring text ----------
function measureHost() {
  let host = document.getElementById('measure-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'measure-host';
    host.className = 'measure-host';
    host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);
  }
  return host;
}

// Widths in pixels of the given {text, kind} entries; `kind` picks the font class (value, player, season, head, rank).
function measureTexts(entries) {
  const host = measureHost();
  host.innerHTML = entries.map((entry) => `<span class="measure-${entry.kind}">${escapeHtml(entry.text)}</span>`).join('');
  return Array.from(host.children, (span) => span.getBoundingClientRect().width);
}

function longestFirst(texts) {
  return [...new Set(texts)].sort((a, b) => b.length - a.length).slice(0, CANDIDATE_TEXT_LIMIT);
}

function distinctShapes(texts) {
  return [...new Set(texts.map((text) => text.replace(/\d/g, '0')))];
}

// Texts that could be the widest in a column, with the font class to measure them in.
function valueCandidates(column, view) {
  // Every name in the season, not only the filtered rows: the column keeps its width while filtering, and the widest
  // name in pixels is not always the one with the most letters.
  if (column.key === 'Player') return [...new Set(view.season.cols.Player)].map((text) => ({ text, kind: 'player' }));

  const texts = [];
  for (const row of view.rows) {
    const text = cellText(view.season, row, column);
    if (text !== null) texts.push(text);
  }
  const chosen = column.format === 'text' ? longestFirst(texts) : distinctShapes(texts);
  return chosen.map((text) => ({ text, kind: column.key === 'Season' ? 'season' : 'value' }));
}

function widestValues(view) {
  const entries = [];
  const owners = [];   // which column each measured value belongs to
  view.columns.forEach((column, index) => {
    for (const entry of valueCandidates(column, view)) { entries.push(entry); owners.push(index); }
  });
  const widest = view.columns.map(() => 0);
  measureTexts(entries).forEach((width, i) => { widest[owners[i]] = Math.max(widest[owners[i]], width); });
  return widest;
}

// Width of a rank number of 1 to 4 digits (a column's own widest number, see widestNumberDigits in ranks.js).
function digitsWidths() {
  const digitCounts = Array.from({ length: MAX_RANK_DIGITS }, (unused, index) => index + 1);
  return measureTexts(digitCounts.map((digits) => ({ text: '0'.repeat(digits), kind: 'rank' })));
}

// The room a number takes beside a value, for each digit count. In percentile mode the number is a chip, so its side padding is part of it.
function numberSlots(widthsOfDigits, rankMode, chipPad) {
  const extra = rankMode === 'percentile' ? 2 * chipPad : 1;
  return new Map(widthsOfDigits.map((width, index) => [index + 1, Math.ceil(width) + extra]));
}

// ---------- measuring headers (desktop) ----------
let headerCache = new Map();

// Forget the measured headers: call when the web font has arrived, because the same names are wider or narrower in it.
export function forgetMeasurements() {
  headerCache = new Map();
}

// Width of a header cell's content on one line, measured on the real markup in a hidden header cell inside `wrap`, so the table's own
// styles apply. The cell is drawn as wide as its content needs, and nothing wraps.
function makeHeaderMeter(wrap) {
  const holder = document.createElement('div');
  holder.className = 'measure-header';
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML = '<table><thead><tr><th></th></tr></thead></table>';
  wrap.appendChild(holder);
  const cell = holder.querySelector('th');

  return {
    width(text, hasTriangle, hasInfo) {
      const key = `${text}|${hasTriangle}|${hasInfo}`;
      if (!headerCache.has(key)) {
        cell.innerHTML = headerContentHtml(text, hasTriangle, hasInfo ? MEASURING_INFO_BUTTON : '');
        cell.firstElementChild.style.cssText = 'width: max-content; max-width: none; flex-wrap: nowrap';
        headerCache.set(key, cell.firstElementChild.getBoundingClientRect().width);
      }
      return headerCache.get(key);
    },
    remove: () => holder.remove(),
  };
}

// Width of the header on one line, with its triangle (sorted column) and "i" button.
function oneLineWidth(meter, column, isSorted, hasInfo) {
  return Math.ceil(meter.width(column.name, isSorted, hasInfo)) + SAFETY_PIXELS;
}

// Narrowest width at which the name fits on two lines. The triangle and the "i" button belong to the last line, so the last line is
// measured with them and the first line without.
function twoLineWidth(meter, column, isSorted, hasInfo) {
  const pieces = headerPieces(column.name);
  let narrowest = meter.width(column.name, isSorted, hasInfo);
  for (let split = 1; split < pieces.length; split++) {
    const firstLine = meter.width(pieces.slice(0, split).join('').trimEnd(), false, false);
    const lastLine = meter.width(pieces.slice(split).join('').trimEnd(), isSorted, hasInfo);
    narrowest = Math.min(narrowest, Math.max(firstLine, lastLine));
  }
  return Math.ceil(narrowest) + SAFETY_PIXELS;
}

// ---------- desktop ----------
// Everything measured once per fit that does not depend on the spacing step.
function measureForDesktop(view, wrap) {
  const meter = makeHeaderMeter(wrap);
  const headers = view.columns.map((column) => {
    const isSorted = view.sort?.key === column.key;
    const hasTooltip = Boolean(view.glossary.entries[column.key]?.tooltip);
    // A funnel column has its "i" on the second line, beside the funnel, so the name line is measured with the name and triangle only; the
    // column is never narrower than its second line: two 24px targets (one without a tooltip).
    const isFunnelColumn = hasFunnel(column, view);
    const hasInfoOnNameLine = hasTooltip && !isFunnelColumn;
    const toolsWidth = isFunnelColumn ? (hasTooltip ? 2 : 1) * cssPixels('--tool-size') : 0;
    return {
      oneLine: Math.max(oneLineWidth(meter, column, isSorted, hasInfoOnNameLine), toolsWidth),
      twoLine: Math.max(twoLineWidth(meter, column, isSorted, hasInfoOnNameLine), toolsWidth),
    };
  });
  meter.remove();
  return { headers, widestValue: widestValues(view), digitWidths: digitsWidths() };
}

// Natural and two-line widths of every column at one spacing step.
function widthsAtStep(step, view, measured) {
  const slots = numberSlots(measured.digitWidths, view.rankMode, step.chipPad);
  const rankGap = view.rankMode === 'percentile' ? step.chipGap : step.rankGap;
  const groups = bannerGroups(view);
  // Where two or more banners show, a group's first column has at least the minimum gutter (css: .apart), whatever the step's own.
  const gutter = groups.apart ? Math.max(step.gutter, cssPixels('--apart-gutter-min')) : step.gutter;
  // The frozen first column. On touch screens the Player column always draws its compare box; the card's Season column has none.
  const frozenPadLeft = cssPixels(NO_HOVER.matches && view.columns[0].key === 'Player' ? '--player-pad-left-pick' : '--player-pad-left');

  const natural = [];
  const twoLine = [];
  view.columns.forEach((column, index) => {
    const padding = index === 0
      ? frozenPadLeft + step.padRight + SAFETY_PIXELS
      : step.padLeft + step.padRight + (groups.starts.has(column.key) ? gutter - step.padLeft : 0);
    const roomyWidth = step.contentWidthColumns ? undefined : ROOMY_WIDTHS[column.key];
    const hasNumber = view.rankDigits.has(column.key);
    const content = roomyWidth !== undefined
      ? roomyWidth - padding
      : measured.widestValue[index] + (hasNumber ? rankGap + slots.get(view.rankDigits.get(column.key)) : 0);

    natural.push(Math.ceil(Math.max(content, measured.headers[index].oneLine, MIN_CONTENT_WIDTH) + padding));
    twoLine.push(Math.ceil(Math.max(content, measured.headers[index].twoLine, MIN_CONTENT_WIDTH) + padding));
  });
  return { natural, twoLine };
}

const scrollBarWidth = (wrap) => wrap.offsetWidth - wrap.clientWidth;

// The width the table may fill: the content width of the room around the frame (the box, and the frame around it, are only as wide as
// the table when the columns have room, so they cannot tell how much room there is), less the frame's side margins and the box's own
// vertical scroll bar. A room that scrolls (the player card's body) gives up its own scroll bar's width too.
function availableWidth(wrap, frame) {
  const room = frame.parentElement;
  const margins = 2 * parseFloat(getComputedStyle(frame).marginLeft);
  const roomWidth = room.getBoundingClientRect().width - (room.offsetWidth - room.clientWidth);
  return Math.floor(roomWidth - margins) - scrollBarWidth(wrap);
}

function planForDesktop(wrap, frame, view) {
  const measured = measureForDesktop(view, wrap);
  const layout = decideWidths(STEPS, (step) => widthsAtStep(step, view, measured), availableWidth(wrap, frame));
  const tableWidth = layout.widths.reduce((sum, width) => sum + width, 0);
  return {
    widths: layout.widths,
    step: layout.step,
    numberSlots: numberSlots(measured.digitWidths, view.rankMode, layout.step.chipPad),
    // Natural widths leave room on the right: the box is then only as wide as its table plus its scroll bar.
    boxWidth: layout.how === 'natural' ? tableWidth + scrollBarWidth(wrap) : null,
    decision: { branch: layout.branch, how: layout.how, step: layout.step.number, tableWidth, scrolls: layout.scrolls },
  };
}

// ---------- phone ----------
// Narrowest width at which a header name fits on two lines or fewer (the "i" button sits below it, so it does not widen the column).
// Without this, a narrow number column would wrap a name like "PullUp 3PA/75" onto three lines. The sort triangle of the sorted column
// follows the last word, so it adds to the last line.
function headerNameWidth(name, isSorted) {
  const pieces = headerPieces(name);
  const lines = [];   // for every place to break the name, the text of the first line and of the second line
  for (let split = 1; split <= pieces.length; split++) {
    lines.push({ text: pieces.slice(0, split).join('').trimEnd(), kind: 'head' }, { text: pieces.slice(split).join(''), kind: 'head' });
  }
  const widths = measureTexts(lines);
  const triangle = isSorted ? cssPixels('--sort-marker-width') + cssPixels('--sort-marker-gap') : 0;

  let narrowest = Infinity;
  for (let split = 1; split <= pieces.length; split++) {
    const firstLine = widths[2 * (split - 1)];
    const secondLine = widths[2 * split - 1];
    const wider = secondLine > 0 ? Math.max(firstLine, secondLine + triangle) : firstLine + triangle;   // no second line: the name is on one
    narrowest = Math.min(narrowest, wider);
  }
  return narrowest;
}

function phoneWidths(view, widestValue, slots) {
  const cellPadding = 2 * cssPixels('--cell-pad-x');
  const rankGap = cssPixels(view.rankMode === 'percentile' ? '--chip-gap' : '--rank-gap');
  const infoWidth = cssPixels('--info-size');
  // Where two or more banners show, a group's first column is padded on the left up to the minimum gutter (css: .apart).
  const groups = bannerGroups(view);
  const extraGutter = groups.apart ? Math.max(0, cssPixels('--apart-gutter-min') - cssPixels('--table-gutter')) : 0;
  return view.columns.map((column, index) => {
    if (column.key === 'Player') return cssPixels('--player-width-phone');
    const valueWidth = widestValue[index] + (view.rankDigits.has(column.key) ? rankGap + slots.get(view.rankDigits.get(column.key)) : 0);
    const nameWidth = headerNameWidth(column.name, view.sort.key === column.key);
    const gutterWidth = groups.starts.has(column.key) ? extraGutter : 0;
    return Math.ceil(Math.max(valueWidth, nameWidth, view.glossary.entries[column.key]?.tooltip ? infoWidth : 0) + cellPadding + gutterWidth);
  });
}

// If the columns together are narrower than the box they are stretched evenly.
function stretchToBox(widths, availableWidth) {
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total < availableWidth) {
    const stretch = (availableWidth - widths[0]) / (total - widths[0]);
    const stretched = widths.map((width, index) => (index === 0 ? width : Math.floor(width * stretch)));
    stretched[stretched.length - 1] += availableWidth - stretched.reduce((sum, width) => sum + width, 0);   // rounding leftover
    return stretched;
  }
  return widths;
}

function planForPhone(wrap, frame, view) {
  const slots = numberSlots(digitsWidths(), view.rankMode, cssPixels('--chip-pad'));
  return {
    widths: stretchToBox(phoneWidths(view, widestValues(view), slots), availableWidth(wrap, frame) - 1),
    step: null,   // the tokens' own spacing applies
    numberSlots: slots,
    boxWidth: null,
    decision: null,
  };
}

// ---------- plan, then apply ----------
// Decides the column widths and the spacing for `view`. Nothing in the table is touched, so this can run before the table's new rows are
// put in: the browser then styles and lays out those rows once, with their final spacing, instead of once before and once after.
// `frame` is the element around the box that carries its side margins (the stats table's frame; the card's box has no frame, so it is its
// own): its parent is the room the table may fill. The box must be shown.
// Returns the plan, with `decision` = what the width rule decided on a desktop window ({ branch, step, ... }), null on a phone.
export function planColumns(wrap, frame, view, isPhone) {
  return isPhone ? planForPhone(wrap, frame, view) : planForDesktop(wrap, frame, view);
}

// Writes a plan into the table: spacing, number slots, the <col> widths and the box's width.
export function applyColumns(grid, wrap, plan) {
  for (const [property, key] of Object.entries(STEP_PROPERTIES)) {
    if (plan.step) grid.style.setProperty(property, `${plan.step[key]}px`); else grid.style.removeProperty(property);
  }
  plan.numberSlots.forEach((width, digits) => grid.style.setProperty(`--rank-slot-${digits}`, `${width}px`));
  grid.querySelectorAll('col').forEach((col, index) => { col.style.width = `${plan.widths[index]}px`; });
  grid.style.width = `${plan.widths.reduce((sum, width) => sum + width, 0)}px`;
  wrap.style.width = plan.boxWidth === null ? '' : `${plan.boxWidth}px`;
}

// The player card's table by the desktop rule (the card's box is its own frame): the columns that fit are spread over the box; when even
// the tightest spacing does not fit, the table keeps its own width and the box scrolls. Returns whether the box scrolls.
export function fitCardTable(grid, wrap, view) {
  const plan = planColumns(wrap, wrap, view, false);
  applyColumns(grid, wrap, plan);
  if (!plan.decision.scrolls) { grid.style.removeProperty('width'); wrap.style.removeProperty('width'); }   // the table takes the box's width
  return plan.decision.scrolls;
}
