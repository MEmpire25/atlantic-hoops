// Header tooltip, used by the stats table and by the player card's seasons table (each with its own tip element and grid). Opens on hover or
// keyboard focus of the header's small "i" button only; a click or tap on the "i" (or Enter) pins it and moves focus to its glossary
// link. Esc closes it and returns focus to the button.
import { escapeHtml, glossaryLink } from './text.js?v=f8d61f84e1';
import { columnLabel } from './column-label.js?v=f8d61f84e1';

const HIDE_DELAY_MS = 180;   // lets the pointer travel from the header to the tooltip without it closing

// `describeColumn(key)` returns { column, tooltip, link } for the column (`link` only when the glossary entry is not the
// column's own anchor); the caller knows the manifest and the glossary, this module only handles showing and hiding.
export function setUpTooltip(tipElement, grid, describeColumn) {
  let pinnedKey = null;
  let shownKey = null;
  let hideTimer = null;
  let ignoreFocus = false;

  function contentHtml(key) {
    const { column, tooltip, link } = describeColumn(key);
    return `<div class="tip-title">${escapeHtml(columnLabel(column))}</div><p>${escapeHtml(tooltip)}</p>` +
      (column.source ? `<p>Source: ${escapeHtml(column.source)}</p>` : '') +
      `<a class="tip-link" href="${link ?? glossaryLink(key)}">Glossary &rarr;</a>`;
  }

  function markPinnedButton() {
    for (const button of grid.querySelectorAll('.info')) {
      button.setAttribute('aria-expanded', String(button.dataset.info === pinnedKey));
    }
  }

  // The tooltip is placed under the "i" button's header cell; a button outside a table (the player card's Standouts view) anchors on itself.
  function show(key, button, pin) {
    clearTimeout(hideTimer);
    shownKey = key;
    pinnedKey = pin ? key : null;
    tipElement.innerHTML = contentHtml(key);
    tipElement.hidden = false;

    // Measure at the left edge first: a tooltip last shown near the right edge would otherwise wrap narrower.
    tipElement.style.left = '0px';
    const anchor = (button.closest('th') ?? button).getBoundingClientRect();
    const infoLeft = button.getBoundingClientRect().left;
    const width = tipElement.offsetWidth;
    const height = tipElement.offsetHeight;
    const below = anchor.bottom + 6;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, anchor.top - height - 6) : below;
    // Start at the (i), not the cell: on a wide cell the name and (i) sit far from the cell's left edge.
    // clientWidth excludes the scrollbar, so the tooltip never slides under it.
    const visibleWidth = document.documentElement.clientWidth;
    tipElement.style.left = `${Math.max(8, Math.min(infoLeft, visibleWidth - width - 8))}px`;
    tipElement.style.top = `${top}px`;
    markPinnedButton();
  }

  function hide(force) {
    if (pinnedKey && !force) return;
    tipElement.hidden = true;
    pinnedKey = null;
    shownKey = null;
    markPinnedButton();
  }

  function hideSoon() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => hide(false), HIDE_DELAY_MS);
  }

  // Only the "i" opens the tooltip; the rest of the header cell sorts, so hovering or focusing it must stay quiet.
  // Hover is judged on pointer movement, not on mouseover: a header click re-fits the columns, which can slide another "i" under a
  // pointer that has not moved, and the browser then reports mouseover for it. Such an event comes with the pointer's old position.
  let pointerX = null;
  let pointerY = null;
  grid.addEventListener('mousedown', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  });
  grid.addEventListener('mousemove', (event) => {
    const moved = event.clientX !== pointerX || event.clientY !== pointerY;
    pointerX = event.clientX;
    pointerY = event.clientY;
    const button = event.target.closest('.info');
    if (button && shownKey === button.dataset.info) clearTimeout(hideTimer);   // back on the "i" whose tooltip is open: keep it open
    if (moved && button && !pinnedKey && shownKey !== button.dataset.info) show(button.dataset.info, button, false);
  });
  grid.addEventListener('mouseout', (event) => {
    if (event.target.closest('.info') && !pinnedKey) hideSoon();
  });
  grid.addEventListener('focusin', (event) => {
    const button = event.target.closest('.info');
    if (button && !pinnedKey && !ignoreFocus) show(button.dataset.info, button, false);
  });
  grid.addEventListener('focusout', () => { if (!pinnedKey) hideSoon(); });
  tipElement.addEventListener('mouseenter', () => clearTimeout(hideTimer));
  tipElement.addEventListener('mouseleave', () => { if (!pinnedKey) hideSoon(); });

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('.info');
    if (!button) return;
    const key = button.dataset.info;
    if (pinnedKey === key) {
      hide(true);
    } else {
      show(key, button, true);
      tipElement.querySelector('.tip-link').focus();
    }
  });

  document.addEventListener('click', (event) => {
    if (!tipElement.contains(event.target) && !event.target.closest('.info')) hide(true);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || tipElement.hidden) return;
    const wasPinned = pinnedKey !== null;
    const key = shownKey;
    hide(true);
    if (!wasPinned) return;
    // Focus goes back to the button that opened the tooltip, without the focus handler reopening it.
    ignoreFocus = true;
    grid.querySelector(`.info[data-info="${CSS.escape(key)}"]`)?.focus();
    ignoreFocus = false;
  });

  return { hide: () => hide(true) };
}
