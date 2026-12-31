// The column filter box: a Value | Percentile switch, two optional boxes (From, To), a line saying how many players the table would show, and
// Apply / Remove. On a computer it hangs under the header cell of the funnel clicked (or under the filter's item) and follows it; on a phone
// it sits inline in the Filters panel. It keeps its own draft of what is typed; main.js owns the filters and is told through `host`.
//
// host = {
//   isPhone():          true on a phone,
//   inlineHost:         the element the box goes in on a phone,
//   describe(key):      { label, unit, hasPercentile, lowerIsBetter } for the column,
//   countWith(filter):  { shown, of } players the table would show with this filter set (replacing the column's own),
//   findAnchor(draft):  the element a floating box hangs from, or null when it is not on screen,
//   apply(filter), remove(key): the visitor's choice,
// }
import { escapeHtml } from './text.js?v=9dec79b977';
import { boundsProblem, parseBound } from './column-filters.js?v=9dec79b977';

const EDGE_GAP = 8;     // the box keeps this far from the window's edges
const ANCHOR_GAP = 4;   // and this far below the header cell or item it hangs from

export function setUpColumnFilterBox(host) {
  let draft = null;        // { key, mode, from, to, existing } while the box is open; from and to are the typed texts
  let boxElement = null;
  let returnFocusTo = null;

  // ---------- what the typed bounds mean ----------
  function candidate() {
    return { key: draft.key, mode: draft.mode, from: parseBound(draft.from), to: parseBound(draft.to) };
  }

  // '' when the bounds can be applied; otherwise the words for the visitor ('' too while nothing is typed: see canApply).
  function problem() {
    const { from, to, mode } = candidate();
    if (Number.isNaN(from) || Number.isNaN(to)) return 'Type a number.';
    return boundsProblem(mode, from, to);
  }

  const hasBound = () => draft.from.trim() !== '' || draft.to.trim() !== '';
  const canApply = () => hasBound() && problem() === '';

  // ---------- drawing ----------
  function html() {
    const { label, unit, hasPercentile, lowerIsBetter } = host.describe(draft.key);
    const isPercentile = draft.mode === 'percentile';
    const shownUnit = isPercentile ? 'pct' : unit;
    const unitHtml = shownUnit ? `<i>${shownUnit}</i>` : '';
    const hint = isPercentile
      ? `0 to 100, where 100 is best${lowerIsBetter ? ' (here the lowest values)' : ''}. Counted over the players the table ranks, ignoring other column filters.`
      : 'In the units shown. Leave a box empty for no limit. Players with no value are hidden.';
    const modeButton = (mode, text) => `<button type="button" data-cf-mode="${mode}" aria-pressed="${draft.mode === mode}">${text}</button>`;
    const modeSwitch = hasPercentile
      ? `<div class="seg cf-mode" role="group" aria-label="Filter by">${modeButton('value', 'Value')}${modeButton('percentile', 'Percentile')}</div>`
      : '';
    const input = (id, text, value) => `<label>${text}<span class="cf-input"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${escapeHtml(value)}">${unitHtml}</span></label>`;
    return `<div class="cf-box ${host.isPhone() ? 'is-inline' : 'is-floating'}" role="dialog" aria-label="Filter ${escapeHtml(label)}">` +
      `<div class="cf-head"><span class="cf-title">${escapeHtml(label)}</span><button type="button" class="cf-close" data-cf-close aria-label="Close without applying">&times;</button></div>` +
      `${modeSwitch}<div class="cf-fields">${input('cf-from', 'From', draft.from)}${input('cf-to', 'To', draft.to)}</div>` +
      `<p class="cf-hint">${hint}</p><p class="cf-error" id="cf-error" role="alert"></p><p class="cf-count" id="cf-count"></p>` +
      `<div class="cf-foot">${draft.existing ? '<button type="button" class="link-btn" data-cf-remove-box>Remove</button>' : '<span></span>'}` +
      '<button type="button" class="btn primary" id="cf-apply" data-cf-apply>Apply</button></div></div>';
  }

  // The parts that follow the typing: the error, the count line and whether Apply is on. The count line changes the box's height, so a
  // floating box is placed again.
  function refreshLiveParts() {
    const message = problem();
    boxElement.querySelector('#cf-apply').disabled = !canApply();
    boxElement.querySelector('#cf-error').textContent = message;
    const { shown, of } = canApply() ? host.countWith(candidate()) : { shown: null };
    boxElement.querySelector('#cf-count').textContent = shown === null ? '' : `Table would show ${shown} of ${of} players`;
    if (!host.isPhone()) place();
  }

  // A header's funnel the table has scrolled sideways out of sight: past the table's edge or under the frozen Player column. (An item under
  // the bar never scrolls away.)
  function funnelIsScrolledOut(anchor) {
    const funnel = anchor.querySelector('[data-funnel]');
    if (!funnel) return false;
    const funnelRect = funnel.getBoundingClientRect();
    const frozenRight = anchor.closest('table').querySelector('th.player').getBoundingClientRect().right;
    return funnelRect.right <= frozenRight || funnelRect.left >= anchor.closest('.table-wrap').getBoundingClientRect().right;
  }

  // The box hangs just below the anchor, its left edge on the anchor's left edge. Near the right edge of the window it flips, so its right
  // edge lines up with the anchor's right edge; too low for the window, it opens above. An anchor that is no longer on screen (the column left
  // the table, or its funnel was scrolled out of the table's sight sideways) closes the box.
  function place() {
    const anchor = host.findAnchor(draft);
    if (!anchor || funnelIsScrolledOut(anchor)) { close(false); return; }
    const anchorRect = anchor.getBoundingClientRect();
    const tableRect = anchor.closest('.table-wrap')?.getBoundingClientRect();
    const minLeft = Math.max(EDGE_GAP, tableRect?.left ?? 0);
    const maxRight = Math.min(document.documentElement.clientWidth - EDGE_GAP, tableRect?.right ?? Infinity);
    const { offsetWidth: width, offsetHeight: height } = boxElement;
    const left = anchorRect.left + width <= maxRight ? anchorRect.left : anchorRect.right - width;
    const below = anchorRect.bottom + ANCHOR_GAP;
    boxElement.style.left = `${Math.max(minLeft, left)}px`;
    boxElement.style.top = `${below + height > window.innerHeight - EDGE_GAP ? Math.max(EDGE_GAP, anchorRect.top - height - ANCHOR_GAP) : below}px`;
  }

  function draw() {
    boxElement?.remove();
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html();
    boxElement = wrapper.firstElementChild;
    (host.isPhone() ? host.inlineHost : document.body).append(boxElement);
    refreshLiveParts();
  }

  // ---------- opening and closing ----------
  // `existing` is the column's current filter, or null for a new one. `trigger` gets the focus back when the box closes. `typed` (optional,
  // { mode, from, to } as typedDraft gives it) opens the box with what was typed in it before, when the page layout changed under it.
  function open(key, existing, trigger, typed = null) {
    const stored = existing
      ? { mode: existing.mode, from: existing.from === null ? '' : String(existing.from), to: existing.to === null ? '' : String(existing.to) }
      : { mode: 'value', from: '', to: '' };
    draft = { key, ...stored, ...typed, existing: Boolean(existing) };
    returnFocusTo = trigger;
    draw();
    boxElement.querySelector('#cf-from').focus({ preventScroll: true });
    if (host.isPhone()) boxElement.scrollIntoView({ block: 'nearest' });
  }

  function close(giveFocusBack) {
    if (!draft) return;
    boxElement.remove();
    boxElement = null;
    draft = null;
    if (giveFocusBack) returnFocusTo?.focus({ preventScroll: true });
  }

  function apply() {
    if (!canApply()) return;
    const filter = candidate();
    close(false);
    host.apply(filter);
  }

  function removeFilter() {
    const { key } = draft;
    close(false);
    host.remove(key);
  }

  // ---------- events ----------
  // Switching mode empties the boxes: the units change, and a typed 65 would mean something else.
  function switchMode(mode) {
    draft.mode = mode;
    draft.from = '';
    draft.to = '';
    draw();
    boxElement.querySelector('#cf-from').focus({ preventScroll: true });
  }

  document.addEventListener('click', (event) => {
    if (!draft) return;
    const control = event.target.closest('button');
    if (control?.hasAttribute('data-cf-close')) close(true);
    else if (control?.hasAttribute('data-cf-apply')) apply();
    else if (control?.hasAttribute('data-cf-remove-box')) removeFilter();
    else if (control?.dataset.cfMode) switchMode(control.dataset.cfMode);
    // A click elsewhere closes a floating box. The funnels and items open boxes of their own, and the phone's box lives in the panel.
    else if (!host.isPhone() && !event.target.closest('.cf-box, [data-funnel], [data-cf-edit]')) close(false);
  });

  document.addEventListener('input', (event) => {
    if (!draft || !event.target.closest('.cf-box')) return;
    if (event.target.id === 'cf-from') draft.from = event.target.value;
    else if (event.target.id === 'cf-to') draft.to = event.target.value;
    refreshLiveParts();
  });

  // Tab and Shift+Tab go round inside a floating box, as in any dialog (the box is at the end of the page, so Tab would otherwise leave it
  // open and land at the top of the page). The phone's box is a part of its panel and is left to the page's own order.
  function keepTabInsideBox(event) {
    const stops = [...boxElement.querySelectorAll('button:not(:disabled), input')];
    const [first, last] = [stops[0], stops[stops.length - 1]];
    const leavingForward = !event.shiftKey && event.target === last;
    const leavingBackward = event.shiftKey && event.target === first;
    if (!leavingForward && !leavingBackward) return;
    event.preventDefault();
    (leavingForward ? first : last).focus({ preventScroll: true });
  }

  document.addEventListener('keydown', (event) => {
    if (!draft) return;
    if (event.key === 'Escape') close(true);
    if (event.key === 'Tab' && !host.isPhone() && event.target.closest('.cf-box')) keepTabInsideBox(event);
    if (event.key === 'Enter' && event.target.closest('.cf-box') && event.target.tagName === 'INPUT') {
      // Without this the browser goes on to the key's Enter press, which lands on the funnel that now has the focus and opens the box again.
      event.preventDefault();
      apply();
    }
  });

  // The table scrolls under a floating box: it keeps to its header (the capture phase also hears the table box's own scroll). A box that is
  // still inline when the window has just become wide is left alone: the page is about to draw it again in its new place (main.js).
  const keepPlaced = () => { if (draft && !host.isPhone() && boxElement.classList.contains('is-floating')) place(); };
  window.addEventListener('resize', keepPlaced);
  document.addEventListener('scroll', keepPlaced, true);

  return {
    open,
    close,
    openKey: () => draft?.key ?? null,
    typedDraft: () => (draft ? { mode: draft.mode, from: draft.from, to: draft.to } : null),
    // The table was drawn again: its header cells are new elements, and the filters behind the count line may have changed.
    refresh() {
      if (draft) refreshLiveParts();
    },
  };
}
