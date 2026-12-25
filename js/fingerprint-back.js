// The back of the player card: the Fingerprint, one barcode row per tab with a mark for every ranked stat of the chosen season. The card
// (player-tile.js) owns what is chosen (the player, the season, the season type) and what a click does; this module draws the back from that,
// turns the card over and back, and answers the pointer. The flow of a drawing, top to bottom:
//   the marks of the season (fingerprint-marks.js) -> the print's markup (fingerprint-html.js) -> fit it to the back's body
//   (fingerprint-fit.js) -> draw the strips (fingerprint-strips.js)
//
// The back is one element inside the card, on top of the front. While the card is turned over, every other part of the card is inert (no
// focus, no clicks, hidden from screen readers). The back is built the first time the card is turned, so a card that is never turned over
// has none of it.
//
// `host`: manifest, isPhone() and current(), which returns what the back shows now:
//   { name, kickerHtml, type, season, block, noSeasonsHtml, stamp: { path, state } }
// `block` is undefined for a season type the player has no season in; `noSeasonsHtml` is then what the back says.
import { buildRankedPool, buildStatPool, pickStandouts } from './standouts-lists.js?v=8ede3f750a';
import { markRows, countMarks } from './fingerprint-marks.js?v=8ede3f750a';
import { backFrameHtml, printHtml, flagHtml } from './fingerprint-html.js?v=8ede3f750a';
import { fitPrint } from './fingerprint-fit.js?v=8ede3f750a';
import { drawStrips, nearestMark, markX, ringMark } from './fingerprint-strips.js?v=8ede3f750a';
import { stripLabel } from './fingerprint-copy.js?v=8ede3f750a';
import { NO_PICTURE_TITLE } from './standouts-copy.js?v=8ede3f750a';
import { fillStampPath, fillStampState } from './stamp.js?v=8ede3f750a';

const RESIZE_DELAY_MS = 160;
const $ = (id) => document.getElementById(id);

export function setUpFingerprintBack(host) {
  const card = $('tile');
  const rankedPool = buildRankedPool(host.manifest);
  const namedPool = buildStatPool(host.manifest);
  let back = null;       // the back's parts, once built (see buildBack)
  let turned = false;
  let turnTicket = 0;    // a turn that a newer turn has overtaken stops where it is
  let strips = [];       // the strips on screen, for the pointer
  let ringedStrip = null;   // the strip that has a ringed mark

  // ---------- building and drawing ----------
  // The back's tools and AH are the front's own, copied without their ids; the camera is greyed out like the front's on Standouts.
  function buildBack() {
    const tools = card.querySelector('.tile-tools').cloneNode(true);
    tools.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
    tools.querySelectorAll('[data-state]').forEach((element) => delete element.dataset.state);
    const camera = tools.querySelector('[data-card-act="shot"]');
    camera.setAttribute('aria-disabled', 'true');
    camera.title = NO_PICTURE_TITLE;
    const mark = card.querySelector('.tile-mark').outerHTML.replaceAll('tile-mark-clip', 'fpb-mark-clip');   // the clip's id must stay unique

    const root = document.createElement('div');
    root.className = 'fpb';
    root.hidden = true;
    root.innerHTML = backFrameHtml(tools.outerHTML, mark.replace(/ id="[^"]*"/g, ''));
    card.append(root);
    back = {
      root,
      head: root.querySelector('.fpb-head'),
      controls: root.querySelector('.fpb-controls'),
      kicker: root.querySelector('.tile-kicker'),
      name: root.querySelector('h2'),
      typeButtons: [...root.querySelectorAll('[data-tile-type]')],
      seasonField: root.querySelector('.so-season-field'),
      seasonSelect: root.querySelector('[data-card-season]'),
      seasonLive: root.querySelector('.so-live'),
      frontButton: root.querySelector('.fpb-front'),
      body: root.querySelector('.fpb-body'),
      printHost: root.querySelector('.fp-host'),
      stampPath: root.querySelector('.fpb-stamp-id'),
      stampState: root.querySelector('.fpb-stamp-state'),
      toolStatus: root.querySelector('.fpb-tool-status'),
    };
    back.body.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse') pointAt(event); });
    back.body.addEventListener('pointerdown', (event) => { if (event.pointerType !== 'mouse') pointAt(event); });
    back.body.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') pointAt(null); });   // a finger leaves the screen when it lifts, and the flag stays
    back.body.addEventListener('scroll', () => pointAt(null));
    for (const eventName of ['pointerover', 'focusin']) back.body.addEventListener(eventName, (event) => lightDotOfName(event.target.closest('.fp-lab')));
    back.body.addEventListener('focusout', () => lightDotOfName(null));
  }

  // "Front" stands at the right end of the control row; on a phone, where that row has no room, at the top left of the head.
  function placeFrontButton() {
    const parent = host.isPhone() ? back.head : back.controls;
    if (back.frontButton.parentElement === parent) return;
    if (host.isPhone()) parent.prepend(back.frontButton); else parent.append(back.frontButton);
  }

  // The head, controls and stamp are filled in place, so the control the visitor used keeps the keyboard focus while the print is redrawn.
  function fillFrame({ name, kickerHtml, type, season, block, stamp }) {
    back.name.textContent = name;
    back.kicker.innerHTML = kickerHtml;
    for (const button of back.typeButtons) button.setAttribute('aria-pressed', String(button.dataset.tileType === type));
    // A season type the player has no season in has no Season field, as on the front.
    back.seasonField.hidden = !block;
    back.seasonSelect.innerHTML = (block?.seasons ?? []).map((label) => `<option value="${label}"${label === season ? ' selected' : ''}>${label}</option>`).join('');
    back.seasonLive.hidden = season !== host.manifest.in_progress[type];
    fillStampPath(back.stampPath, stamp.path);
    fillStampState(back.stampState, stamp.state);
    placeFrontButton();
  }

  // Draws the back from what the card has chosen now. Does nothing while the card is face up.
  function draw() {
    if (!turned) return;
    const state = host.current();
    fillFrame(state);
    if (!state.block) {   // the card's own message (the front says the same) in place of the print
      back.printHost.innerHTML = `<div class="panel-msg">${state.noSeasonsHtml}</div>`;
      strips = [];
      ringedStrip = null;
      return;
    }
    const row = state.block.seasons.indexOf(state.season);
    const rows = markRows(rankedPool, pickStandouts(namedPool, state.block, row), state.block, row);
    back.printHost.innerHTML = printHtml(rows, countMarks(rows));
    fitPrint(back.printHost, back.body, host.isPhone());
    strips = drawStrips(back.printHost, rows, (tabRow) => stripLabel(tabRow.tab, tabRow.marks.length));
    ringedStrip = null;
  }

  // ---------- the pointer ----------
  // The mark nearest the pointer (mouse) or the finger (touch) is ringed and named in a small flag over its row. `event` null hides it.
  function pointAt(event) {
    if (strips.length === 0) return;   // the message of a season type with no seasons has no strips
    const flag = back.printHost.querySelector('.fp-flag');
    if (ringedStrip) ringMark(ringedStrip, null);
    ringedStrip = null;
    const strip = event && strips.find((one) => one.element.contains(event.target));
    const mark = strip ? nearestMark(strip, event.clientX) : null;
    flag.hidden = mark === null;
    if (mark === null) return;
    ringMark(strip, mark);
    ringedStrip = strip;
    flag.innerHTML = flagHtml(mark);
    const hostBox = back.printHost.getBoundingClientRect();
    const stripBox = strip.element.getBoundingClientRect();
    const left = stripBox.left - hostBox.left + markX(strip, mark) - flag.offsetWidth / 2;
    flag.style.left = `${Math.max(0, Math.min(hostBox.width - flag.offsetWidth, left))}px`;
    flag.style.top = `${stripBox.top - hostBox.top - flag.offsetHeight - 3}px`;
  }

  // A name rings its dot while the pointer or the keyboard is on it.
  function lightDotOfName(nameLink) {
    for (const dot of back.printHost.querySelectorAll('.fp-dot.is-lit')) dot.classList.remove('is-lit');
    if (nameLink) back.printHost.querySelector(`.fp-dot[data-fp-key="${CSS.escape(nameLink.dataset.fpKey)}"]`)?.classList.add('is-lit');
  }

  // ---------- the turn ----------
  const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const cssMilliseconds = (name) => parseFloat(getComputedStyle(card).getPropertyValue(name));

  // Puts the card in the state of its new face: the back shown or hidden, and everything else inert while the back is shown.
  function setFace(showBack) {
    back.root.hidden = !showBack;
    back.root.classList.remove('is-waiting');
    for (const part of card.children) part.inert = showBack && part !== back.root;
  }

  // The card turns on its upright axis: the face turns away until the card is edge-on, the other face is put in place, and it turns in.
  // With reduced motion nothing rotates; the new face fades in. `animate` false (a link that opens turned) changes at once.
  // Focus goes to "Front" on the back and to the Fingerprint button on the front.
  async function turn(toBack, { animate = true } = {}) {
    if (toBack === turned) return;
    turned = toBack;
    const ticket = ++turnTicket;
    if (toBack) {
      if (back === null) buildBack();
      back.root.hidden = false;
      back.root.classList.add('is-waiting');   // laid out, so it can be measured, but not yet seen
      draw();
    }
    card.classList.remove('is-turning-in', 'is-fading');
    if (animate && !prefersReducedMotion()) {
      card.classList.add('is-turning-out');
      await sleep(cssMilliseconds('--turn-out'));
      if (ticket !== turnTicket) return;
      setFace(toBack);
      card.classList.replace('is-turning-out', 'is-turning-in');
      await sleep(cssMilliseconds('--turn-in'));
      if (ticket !== turnTicket) return;
      card.classList.remove('is-turning-in');
    } else {
      setFace(toBack);
      if (animate) {
        card.classList.add('is-fading');
        await sleep(cssMilliseconds('--turn-fade'));
        if (ticket !== turnTicket) return;
        card.classList.remove('is-fading');
      }
    }
    (toBack ? back.frontButton : $('so-turn'))?.focus({ preventScroll: true });
  }

  // The card closed: the next one opens face up, whatever turn was under way.
  function reset() {
    turned = false;
    turnTicket++;
    card.classList.remove('is-turning-out', 'is-turning-in', 'is-fading');
    if (back === null) return;
    setFace(false);
    strips = [];
    ringedStrip = null;
  }

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(draw, RESIZE_DELAY_MS);
  });

  return { turn, reset, draw, isTurned: () => turned, toolStatus: () => back.toolStatus };
}
