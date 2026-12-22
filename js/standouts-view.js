// The Standouts view of the player card: a chart of the three Impact Aggregates over the seasons, the same three for the chosen season as
// figures, and the Best and Worst lists across every tab. The card (player-tile.js) owns what is chosen; this module draws it and fits it
// to the card. The flow, top to bottom:
//   pick the lists (standouts-lists.js) -> choose the arrangement from the card's width -> write the markup (standouts-html.js) ->
//   fit the list lines to the card's height -> draw the chart (standouts-chart.js)
//
// The arrangement is measured, not set by breakpoints: the card's width picks one of
//   wide    the chart beside the season's block, Best and Worst side by side
//   split   the card in two halves: the chart on the left, Best above Worst on the right
//   single  the chart above Best above Worst (only for a card too narrow even for split)
//   phone   one column (the phone's own layout, see the stylesheet)
// and the card body's height picks the height of a list line. The view never scrolls on a computer.
//
// `host`: manifest, columnsByKey and isPhone(). What the visitor chooses here (a season in the Season select, a tab link) is handled by the
// card, which also decides when the view is drawn again (a new season, season type or window size).
import { buildStatPool, pickStandouts } from './standouts-lists.js?v=7112ca16e7';
import { impactSeasons, restingSeason } from './standouts-season.js?v=7112ca16e7';
import { drawImpactChart } from './standouts-chart.js?v=7112ca16e7';
import { figuresHtml, viewHtml } from './standouts-html.js?v=7112ca16e7';

const LIST_LINE_MAX_PX = 38;
const LIST_LINE_MIN_PX = 20;
const COMPACT_BELOW_LINE_PX = 26;     // a line that would come out shorter than this makes the compact set apply first
const LIST_MIN_WIDTH_PX = 368;        // a list line always has 220px for a stat's name, its (i) and its tab link, plus its value, bar and percentile
const CHART_MIN_WIDTH_PX = 240;
const BESIDE_CHART_MIN_HEIGHT_PX = 140;
const SINGLE_CHART_HEIGHT_PX = 190;
const PHONE_CHART_HEIGHT_PX = 176;
const FIGURES_CLEAR_PX = 16;          // the figures keep this far from the Season field

const $ = (id) => document.getElementById(id);

export function setUpStandoutsView(host) {
  const pool = buildStatPool(host.manifest);
  const tile = $('tile');
  const view = $('so-view');
  let chart = null;   // the chart on screen, for the tap-outside rule below

  function arrangement() {
    if (host.isPhone()) return 'phone';
    const gap = parseFloat(getComputedStyle(view).columnGap);
    const width = view.getBoundingClientRect().width;
    if (width >= CHART_MIN_WIDTH_PX + gap + 2 * LIST_MIN_WIDTH_PX + gap) return 'wide';
    return width >= CHART_MIN_WIDTH_PX + gap + LIST_MIN_WIDTH_PX ? 'split' : 'single';
  }

  // The Season select with the player's seasons of this type, newest first, and the "in progress" tag when the chosen one is the live season.
  function fillSeasonControl({ block, type, season }) {
    $('so-season-field').hidden = false;
    $('so-season-select').innerHTML = block.seasons.map((label) => `<option value="${label}"${label === season ? ' selected' : ''}>${label}</option>`).join('');
    $('so-season-live').hidden = season !== host.manifest.in_progress[type];
  }

  // The three figures in the control row (a phone has them in the view instead). The full column names if they fit on the Season line with
  // room to spare, otherwise the short names; if even those do not fit, the row wraps them onto a line of their own.
  function placeFigures(block, row) {
    const slot = $('so-figures');
    slot.innerHTML = figuresHtml(host.columnsByKey, block, row);
    slot.classList.remove('short-names');   // measured with the full names, whatever the last drawing chose
    const field = $('so-season-field').getBoundingClientRect();
    const controls = slot.closest('.tile-controls');
    const rowRight = controls.getBoundingClientRect().right - parseFloat(getComputedStyle(controls).paddingRight);
    const box = slot.getBoundingClientRect();
    const fitsWithFullNames = box.top < field.bottom && box.left >= field.right + FIGURES_CLEAR_PX && box.right <= rowRight + 0.5;
    slot.classList.toggle('short-names', !fitsWithFullNames);
  }

  // The list lines are as tall as the card body allows, up to LIST_LINE_MAX_PX. The view is measured at two line heights to learn how much
  // it grows per pixel of line. A line that would come out under COMPACT_BELOW_LINE_PX makes the compact set apply first (less room above
  // the view and around the headings and the note). Lines are never under LIST_LINE_MIN_PX; if even that does not fit, the body scrolls.
  function fitListLines() {
    const body = $('tile-body');
    view.style.removeProperty('--so-line');
    delete view.dataset.compact;
    const room = body.clientHeight - parseFloat(getComputedStyle(body).paddingBottom);
    const usedAt = (line) => {
      view.style.setProperty('--so-line', `${line}px`);
      return view.querySelector('.so-season').getBoundingClientRect().bottom - body.getBoundingClientRect().top;
    };
    const largestLine = () => {
      const usedAtMin = usedAt(LIST_LINE_MIN_PX);
      const growthPerPx = (usedAt(LIST_LINE_MIN_PX + 10) - usedAtMin) / 10;
      return Math.min(LIST_LINE_MAX_PX, LIST_LINE_MIN_PX + Math.floor((room - usedAtMin) / growthPerPx));
    };
    let line = largestLine();
    if (line < COMPACT_BELOW_LINE_PX) {
      view.dataset.compact = 'true';
      line = largestLine();
    }
    view.style.setProperty('--so-line', `${Math.max(LIST_LINE_MIN_PX, line)}px`);
  }

  // Beside the lists (wide, split) the chart leaves room for the button under it, so that the button ends on the season block's last line
  // (the note's); in split it is never taller than it is wide, so that a tall card does not stretch it. Above the lists (single) and on a
  // phone it has a height of its own.
  function chartHeightFor(mode, plot) {
    if (mode === 'phone') return PHONE_CHART_HEIGHT_PX;
    if (mode === 'single') return SINGLE_CHART_HEIGHT_PX;
    const turnButton = view.querySelector('.fp-turn');
    const seasonBottom = view.querySelector('.so-season').getBoundingClientRect().bottom;
    const chartBottom = seasonBottom - turnButton.offsetHeight - parseFloat(getComputedStyle(turnButton).marginTop);
    const tall = Math.max(BESIDE_CHART_MIN_HEIGHT_PX, Math.floor(chartBottom - plot.getBoundingClientRect().top));
    return mode === 'split' ? Math.min(tall, Math.max(BESIDE_CHART_MIN_HEIGHT_PX, Math.floor(plot.clientWidth))) : tall;
  }

  // Draws the view for one season of one player block. `type` is 'rs' or 'po'.
  function render({ block, type, season }) {
    const row = block.seasons.indexOf(season);
    const mode = arrangement();
    tile.dataset.soFit = mode;
    fillSeasonControl({ block, type, season });
    if (mode === 'phone') $('so-figures').innerHTML = ''; else placeFigures(block, row);

    view.innerHTML = viewHtml({ columnsByKey: host.columnsByKey, block, row, lists: pickStandouts(pool, block, row), phone: mode === 'phone' });
    const plot = view.querySelector('.so-plot');
    if (mode === 'single') plot.style.height = `${SINGLE_CHART_HEIGHT_PX}px`;   // above the lists, so its height is part of the fit
    if (mode !== 'phone') fitListLines();

    const seasons = impactSeasons(block, type, host.manifest);
    chart = drawImpactChart(plot, seasons, {
      chosenSeason: season,
      rest: restingSeason(seasons, block),
      width: Math.floor(plot.clientWidth),
      height: chartHeightFor(mode, plot),
      phone: mode === 'phone',
      columnsByKey: host.columnsByKey,
    });
  }

  // A season type the player has no season in: a message in place of the view, and no Season field or figures.
  function renderMessage(messageHtml) {
    $('so-season-field').hidden = true;
    $('so-figures').innerHTML = '';
    view.innerHTML = `<div class="panel-msg">${messageHtml}</div>`;
  }

  // On a touch screen a tap keeps a season's values up; a tap anywhere outside the chart puts the chart back to rest.
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' && chart && !chart.contains(event.target)) chart.showRest();
  });

  return { render, renderMessage };
}
