// The margin note's behaviour around its swarm: the marker for the row (or dot) under the pointer, the note's own scrolling,
// the tag at its edge when that dot is out of view, and the jump that brings it into view.
//
// Nothing here knows about columns or ranks: the host (main.js) says how to describe a row and which table row it is.
import { drawMarker, clearMarker, nearestDot } from './swarm.js?v=fd25917034';
import { escapeHtml } from './text.js?v=fd25917034';

const JUMP_DWELL_MS = 300;             // the pointer must rest on a row this long: sweeping across rows moves nothing
const DOT_REACH = 12;                  // a dot is picked when the pointer is within this many pixels of it
const EDGE_TAG_GRACE_MS = 350;         // leaving the table keeps the tag a moment, so the pointer can reach it and click
const VIEW_MARGIN_TOP = 8;             // a dot closer than this to the pinned head, or to the bottom edge, counts as out of view
const VIEW_MARGIN_BOTTOM = 10;
const JUMP_TARGET_SHARE = 0.4;         // a dot that is brought into view lands this far down the visible part of the note
const MORE_BELOW_TOLERANCE = 2;

// `scroller`: the note's scrolling box. `edgeTag`, `fade`: the two overlays on the note. `grid`: the stats table.
// `host.rowOfTableRow(tr)`: the season row of a table row. `host.describeRow(row)`: { valueText, name, rank: { number, step } | null }.
// `host.linkRow(row)`: marks that row of the table (null removes the mark).
export function setUpSwarmNote({ scroller, edgeTag, fade, grid, host }) {
  const motionAllowed = window.matchMedia('(prefers-reduced-motion: no-preference)');
  let swarm = null;                    // { svg, layout, dotOfRow } while the note shows a swarm
  let hoveredRow = null;
  let hoveredFromDot = false;          // true: the pointer is on the swarm; false: on a table row
  let dwellTimer;
  let graceTimer;

  const swarmHead = () => scroller.querySelector('.mn-swarm-head');
  const headHeight = () => scroller.querySelector('.mn-head').offsetHeight;

  // Where a dot sits in the note's visible box (pixels from its top).
  function dotPosition(row) {
    const top = swarm.svg.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    return top + swarm.dotOfRow.get(row).y;
  }

  function isInView(y) {
    return y >= headHeight() + VIEW_MARGIN_TOP && y <= scroller.clientHeight - VIEW_MARGIN_BOTTOM;
  }

  function scrollNoteTo(top) {
    scroller.scrollTo({ top: Math.max(0, top), behavior: motionAllowed.matches ? 'smooth' : 'auto' });
  }

  function scrollToDot(row) {
    const visibleHeight = scroller.clientHeight - headHeight();
    scrollNoteTo(scroller.scrollTop + dotPosition(row) - headHeight() - visibleHeight * JUMP_TARGET_SHARE);
  }

  // The swarm's resting place: its head line just under the pinned head. One notch of the wheel flips from the words to the picture.
  function restingScrollTop() {
    const headTop = swarmHead().getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    return Math.min(headTop - headHeight(), scroller.scrollHeight - scroller.clientHeight);
  }

  // The jump: to the swarm's resting place when that shows the dot, otherwise to the dot itself. A dot already in view never moves the note.
  function jumpTo(row) {
    const y = dotPosition(row);
    if (isInView(y)) return;
    const dotInContent = scroller.scrollTop + y;
    const rest = restingScrollTop();
    const shownAtRest = dotInContent >= rest + headHeight() + VIEW_MARGIN_TOP && dotInContent <= rest + scroller.clientHeight - VIEW_MARGIN_BOTTOM;
    if (shownAtRest) scrollNoteTo(rest); else scrollToDot(row);
  }

  function updateEdgeTag() {
    const outOfView = hoveredRow !== null && swarm && !isInView(dotPosition(hoveredRow));
    edgeTag.hidden = !outOfView;
    if (!outOfView) return;
    const above = dotPosition(hoveredRow) < headHeight() + VIEW_MARGIN_TOP;
    const { valueText, name, rank } = host.describeRow(hoveredRow);
    edgeTag.classList.toggle('is-above', above);
    edgeTag.innerHTML = `<span class="arr" aria-hidden="true">${above ? '▲' : '▼'}</span><b>${escapeHtml(name)}</b><span class="v">${valueText}</span>` +
      (rank ? `<span class="tag-rank r${rank.step}">${rank.number}</span>` : '');
  }

  function showMarker() {
    if (!swarm) return;
    const dot = hoveredRow === null ? null : swarm.dotOfRow.get(hoveredRow);
    if (dot) drawMarker(swarm.svg, swarm.layout, dot, host.describeRow(hoveredRow)); else clearMarker(swarm.svg);
    updateEdgeTag();
  }

  // `fromDot`: the pointer is on the swarm; the table row is then marked, since the pointer is not on it.
  function setHovered(row, fromDot) {
    hoveredRow = row;
    hoveredFromDot = fromDot;
    host.linkRow(fromDot ? row : null);
    showMarker();
  }

  function clearHoverAfterLeaving() {
    clearTimeout(dwellTimer);
    clearTimeout(graceTimer);
    graceTimer = setTimeout(() => setHovered(null, false), edgeTag.hidden ? 0 : EDGE_TAG_GRACE_MS);
  }

  function updateScrollCues() {
    scroller.classList.toggle('is-scrolled', scroller.scrollTop > 0);
    fade.classList.toggle('is-on', scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - MORE_BELOW_TOLERANCE);
    updateEdgeTag();
  }

  // ---------- events ----------
  grid.addEventListener('mouseover', (event) => {
    if (!swarm) return;
    const tableRow = event.target.closest('tbody tr');
    if (!tableRow) { clearHoverAfterLeaving(); return; }
    clearTimeout(graceTimer);
    const row = host.rowOfTableRow(tableRow);
    if (row === hoveredRow) return;
    setHovered(row, false);
    clearTimeout(dwellTimer);
    dwellTimer = setTimeout(() => { if (swarm && hoveredRow === row && swarm.dotOfRow.has(row)) jumpTo(row); }, JUMP_DWELL_MS);
  });
  grid.addEventListener('mouseleave', () => { if (swarm) clearHoverAfterLeaving(); });

  scroller.addEventListener('pointermove', (event) => {
    if (!swarm) return;
    if (!event.target.closest('svg.swarm')) { if (hoveredFromDot) setHovered(null, false); return; }
    const box = swarm.svg.getBoundingClientRect();
    const dot = nearestDot(swarm.layout, event.clientX - box.left, event.clientY - box.top, DOT_REACH);
    clearTimeout(dwellTimer);   // a dot never moves the note
    clearTimeout(graceTimer);
    if (!dot) { if (hoveredFromDot) setHovered(null, false); return; }
    if (dot.row !== hoveredRow) setHovered(dot.row, true);
  });
  scroller.addEventListener('pointerleave', () => { if (hoveredFromDot) setHovered(null, false); });
  scroller.addEventListener('scroll', updateScrollCues);

  edgeTag.addEventListener('mouseenter', () => clearTimeout(graceTimer));
  edgeTag.addEventListener('mouseleave', clearHoverAfterLeaving);
  edgeTag.addEventListener('click', () => { if (hoveredRow !== null) scrollToDot(hoveredRow); });

  return {
    // Called after the note's content was written. `layout` is null when the note has no swarm.
    show(layout) {
      clearTimeout(dwellTimer);
      const svg = layout ? scroller.querySelector('svg.swarm') : null;
      swarm = svg ? { svg, layout, dotOfRow: new Map(layout.dots.map((dot) => [dot.row, dot])) } : null;
      scroller.style.setProperty('--mn-head-height', `${headHeight()}px`);   // the swarm's resting place stops just under the pinned head
      showMarker();
      updateScrollCues();
    },
    hide() {
      clearTimeout(dwellTimer);
      swarm = null;
      hoveredRow = null;
      hoveredFromDot = false;
      host.linkRow(null);
      edgeTag.hidden = true;
    },
  };
}
