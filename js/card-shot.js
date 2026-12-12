// The picture of the player card: a PNG of the card as the wide (desktop) layout draws it, whatever the visitor's screen.
//
// The card on screen is never touched. Its markup is copied into a hidden frame as wide as the picture (a frame has a window of its own, so
// the stylesheet's phone rules do not apply to it), the table and the chart are drawn again there at that width, and html-to-image
// (js/vendor) turns the copy into a PNG. The library is loaded into the frame, on the first click: it must run in the window that holds the
// card, or it cannot tell which fonts the card uses. The player's photo is not copied: the NBA's server does not let a page draw its pictures
// into an image, and asking it would be a second request for the photo.
//
// The module is used in two places. saveCardImage runs in the page. drawCardForImage runs inside the hidden frame (the frame imports this
// same file), because measuring and drawing use the `document` and the width of the window they run in.
import { fitCardTable } from './measure.js?v=d7ead9f016';
import { playerTableHtml } from './player-table.js?v=d7ead9f016';
import { drawBoxChart, chartSectionHtml, COMFORTABLE_CHART_HEIGHT } from './box-chart.js?v=d7ead9f016';

const LIBRARY_URL = 'js/vendor/html-to-image.js?v=d7ead9f016';
const PIXEL_RATIO = 2;   // the picture has twice the card's pixels, so it stays sharp on screens that scale it

// What the copy of the card leaves out: the photo, the link/camera/close row, the Columns button and its list, the Hide chart button, the
// card's own tooltip and the screen-reader line. The table's rows are drawn again in the frame, so they are not copied either.
const LEFT_OUT = '.headshot, .tile-tools, #tile-tool-status, .picker-wrap, [data-hide-chart], #tile-tip, #tile-grid > *';

// The library copies the page's styles onto the elements it draws, with two gaps that are filled here, from what the frame resolved:
//  - inside an <svg> (the chart, the AH) it copies nothing, though the page's stylesheet decides colours and line weights there;
//  - it lowers every font size to the whole pixel below it, less 0.1, which shrinks the text. Font sizes are left out of what it copies
//    (see saveCardImage) and written onto every element exactly.
const SVG_STYLE_PROPERTIES = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'opacity', 'paint-order', 'font-family', 'font-weight', 'font-variant-numeric', 'letter-spacing', 'text-anchor'];

// ---------- in the page ----------
let frameLoading = null;

// The hidden frame, made once and used for every picture. It has the page's stylesheets, the library and this module.
function loadFrame() {
  frameLoading ??= new Promise((resolve) => {
    const stylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => link.outerHTML).join('');
    const frame = document.createElement('iframe');
    frame.className = 'card-image-frame';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.srcdoc = `<!doctype html><html><head>${stylesheets}</head><body class="card-image"><div id="card-image-holder"></div>` +
      `<script src="${LIBRARY_URL}"></script>` +
      `<script type="module">window.drawCardForImage = import(${JSON.stringify(import.meta.url)}).then((module) => module.drawCardForImage);</script></body></html>`;
    frame.addEventListener('load', () => resolve(frame), { once: true });
    document.body.append(frame);
  });
  return frameLoading;
}

// A copy of the card without `LEFT_OUT`, made node by node so nothing left out is ever created (a copied photo would be requested again).
function copyWithout(node) {
  const copy = node.cloneNode(false);
  for (const child of node.childNodes) {
    if (!child.matches?.(LEFT_OUT)) copy.append(copyWithout(child));
  }
  return copy;
}

function download(blob, fileName) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
}

// `source` is what player-tile.js gives (see shotSource there). Resolves when the download has started.
export async function saveCardImage(source, fileName) {
  const frame = await loadFrame();
  if (!frame.contentWindow.htmlToImage) {   // the library did not arrive (a lost connection): the next click starts again
    frame.remove();
    frameLoading = null;
    throw new Error('The image library did not load');
  }
  const frameDocument = frame.contentDocument;
  frameDocument.documentElement.dataset.theme = document.documentElement.dataset.theme;
  const card = frameDocument.importNode(copyWithout(source.card), true);
  frameDocument.getElementById('card-image-holder').replaceChildren(card);

  await frame.contentWindow.drawCardForImage.then((draw) => draw(card, source));
  // The properties the library copies: all of them, without the page's custom properties (every element would carry hundreds of them, and the values are already resolved) and without font-size.
  const styleProperties = [...frame.contentWindow.getComputedStyle(frameDocument.documentElement)].filter((name) => !name.startsWith('--') && name !== 'font-size');
  // The size is given, not left to the library: it adds the border widths to a whole-pixel inner size, and a window that draws a 1px border
  // thinner (a screen scaled to 125%: 0.8px) made the picture a pixel too narrow.
  const { width, height } = card.getBoundingClientRect();
  const blob = await frame.contentWindow.htmlToImage.toBlob(card, { pixelRatio: PIXEL_RATIO, includeStyleProperties: styleProperties, width: Math.round(width), height: Math.round(height) });
  download(blob, fileName);
}

// ---------- in the hidden frame ----------
// The fonts first: the columns are measured in the text's own font, so a table fitted before the font has arrived would be wrong.
async function fontsLoaded(card) {
  card.offsetHeight;   // lays the card out, which is what starts loading the fonts it uses
  await card.ownerDocument.fonts.ready;
}

// The table at the wide layout: every season is drawn and fitted (so the columns are those of the full table), then the seasons that
// were not in view are taken out.
function drawTable(card, { tableView, shownRows }) {
  const wrap = card.querySelector('#tile-table-wrap');
  if (wrap.hidden) return;
  const grid = card.querySelector('#tile-grid');
  wrap.removeAttribute('style');
  grid.innerHTML = playerTableHtml(tableView);
  const scrolls = fitCardTable(grid, wrap, tableView);
  wrap.classList.toggle('has-more-columns', scrolls);
  const shown = new Set(shownRows);
  grid.tBodies[0].querySelectorAll('tr').forEach((row, position) => { if (!shown.has(tableView.rows[position])) row.remove(); });
}

// The whole chart at the height a computer gives it. A chart that could not be drawn on the card is kept as the card has it.
function drawChart(card, { chart, rankMode }) {
  if (!chart) return;
  const section = card.querySelector('#tile-chart');
  section.innerHTML = chartSectionHtml(chart.column, chart.subtitle, '');
  section.querySelector('.c-key').innerHTML = chart.keyHtml;
  drawBoxChart(section.querySelector('.c-plot'), chart.entries, chart.column, { mode: rankMode, phone: false, height: COMFORTABLE_CHART_HEIGHT, bracketLabel: chart.bracketLabel });
}

function writeResolvedStyles(card) {
  for (const element of [card, ...card.querySelectorAll('*')]) {
    const style = getComputedStyle(element);
    element.style.setProperty('font-size', style.fontSize);
    if (element.closest('svg')) for (const property of SVG_STYLE_PROPERTIES) element.style.setProperty(property, style.getPropertyValue(property));
  }
}

// The nearest box around a text that is not itself part of a line of text: the box whose lines the text is on.
function blockAround(node) {
  let element = node.parentElement;
  while (getComputedStyle(element).display === 'inline') element = element.parentElement;
  return element;
}

// The places where a new line starts in `root`: the text node and the character index of the first letter of every line but the first.
function lineStarts(root) {
  const starts = [];
  let lineBottom = null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (blockAround(node) !== root) continue;   // the text of a box inside `root` (the "i" button of a header) has its own lines
    for (let index = 0; index < node.length; index++) {
      if (!node.data[index].trim()) continue;
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const letter = range.getBoundingClientRect();
      if (lineBottom !== null && letter.top >= lineBottom - 1) {
        starts.push({ node, index });
        lineBottom = letter.bottom;
      } else {
        lineBottom = Math.max(lineBottom ?? letter.bottom, letter.bottom);
      }
    }
  }
  return starts;
}

// A text is drawn again by the library, in a way that can make it a fraction of a pixel wider than it was in the frame, and a line that was
// full then wraps (a header's "Impact Aggregate", on a fixed-height row, ran over the row below). So every text keeps the lines it has in the
// frame: its line breaks are written into it as <br>, and it is told not to wrap.
function keepLinesAsLaidOut(card) {
  const roots = new Set();
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.data.trim() && !node.parentElement.closest('svg')) roots.add(blockAround(node));
  }
  // All measured first, then changed: a change would move what is measured next.
  const plans = [...roots].filter((root) => getComputedStyle(root).whiteSpace === 'normal').map((root) => ({ root, starts: lineStarts(root) }));
  for (const { root, starts } of plans) {
    for (const { node, index } of starts.reverse()) {   // last first, so earlier indexes stay valid
      node.parentNode.insertBefore(document.createElement('br'), node.splitText(index));
    }
    // A <wbr> still lets a nowrap text break when the picture is drawn, so the breaks that are wanted are the <br>s above and the rest go.
    root.querySelectorAll('wbr').forEach((breakHint) => breakHint.remove());
    root.style.whiteSpace = 'nowrap';
  }
}

export async function drawCardForImage(card, source) {
  card.className = 'tile';   // none of the live card's states (photo slot, short header)
  // The tab row's fade belongs to the visitor's window (tabs.js sets it while the live row overflows). The frame is wide enough for every
  // tab, so the picture must not carry it over from the live row.
  card.querySelector('#tile-tabs').classList.remove('has-more-tabs');
  await fontsLoaded(card);
  drawTable(card, source);
  drawChart(card, source);
  await fontsLoaded(card);
  keepLinesAsLaidOut(card);
  writeResolvedStyles(card);
}
