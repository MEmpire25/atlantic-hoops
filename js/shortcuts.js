// Keyboard shortcuts of the stats page. This file is the key map (`buildShortcuts`) and the one place that decides whether a key press is
// meant as a shortcut at all (`setUpShortcuts`). The list shown by "?" (shortcuts-overlay.js) is drawn from the same map.
//
// Every shortcut presses the control it stands for (`.click()`), so what it does is exactly what the click does, a disabled control
// included, and nothing here repeats the page's logic. Keys that other modules already handle are listed without an action:
// "/" (player-search.js) and Esc (the pop-ups and the player card).
import { tabSectionId } from './text.js?v=b381fad69f';
import { setUpShortcutsOverlay } from './shortcuts-overlay.js?v=b381fad69f';

const $ = (id) => document.getElementById(id);

// Inputs of these types take no typed text, so a key pressed on them is still a shortcut (the compare tick boxes in the table).
const NON_TEXT_INPUT_TYPES = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file', 'range', 'color']);

// The pop-ups that keep the keys for themselves while open. With the card open only its own column picker counts (the page behind is inert).
const POPUP_IDS_ON_PAGE = ['picker', 'season-pop', 'ps-pop'];
const POPUP_IDS_ON_CARD = ['tile-picker'];

function visitorIsTyping(target) {
  if (target.closest('textarea, select, [contenteditable]')) return true;
  const input = target.closest('input');
  return input !== null && !NON_TEXT_INPUT_TYPES.has(input.type);
}

// A pinned tooltip holds keyboard focus on its Glossary link; the keys belong to it then.
const focusIsInATooltip = (target) => target.closest('#tip, #tile-tip, #hint') !== null;

function aPopupIsOpen(cardIsOpen) {
  return (cardIsOpen ? POPUP_IDS_ON_CARD : POPUP_IDS_ON_PAGE).some((id) => !$(id).hidden);
}

// Clicks the previous or next tab of a tab row, wrapping at the ends like the arrow keys do. A card still loading has no marked tab yet.
// If focus was on the row it follows to the new tab, as with the arrow keys: the old tab leaves the Tab order once it is not active.
function clickNeighbourTab(tabRow, step) {
  const tabs = [...tabRow.children];
  const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  if (current < 0) return;
  const next = tabs[(current + step + tabs.length) % tabs.length];
  const focusWasOnTheRow = tabRow.contains(document.activeElement);
  next.click();
  if (focusWasOnTheRow) next.focus();
}

// The button of a two-button Rank | Percentile switch that is not pressed.
const clickOtherRankButton = (buttonSelector) => document.querySelector(`${buttonSelector}[aria-pressed="false"]`)?.click();

// `table` is what the key does on the stats page, `card` what it does while a player card is open; a missing side means the key does nothing there.
// `text` is the words the list shows; `run` is absent for keys another module handles. `openList` shows the list of shortcuts.
function buildShortcuts(host, openList) {
  const click = (id) => () => $(id).click();
  // The open list closes itself on "?" (shortcuts-overlay.js), so this action only has to open it.
  const showOrHideList = { text: 'Show or hide this list', run: openList };
  return [
    { key: '?', label: '?', table: showOrHideList, card: showOrHideList },
    { key: '/', label: '/', table: { text: 'Find a player' } },
    // The card's tab keys do nothing on the back: its tabs are out of reach there.
    { key: '[', label: '[', table: { text: 'Previous tab', run: () => clickNeighbourTab($('tabs'), -1) },
      card: { text: 'Previous card tab', run: () => { if (!host.cardIsTurned()) clickNeighbourTab($('tile-tabs'), -1); } } },
    { key: ']', label: ']', table: { text: 'Next tab', run: () => clickNeighbourTab($('tabs'), 1) },
      card: { text: 'Next card tab', run: () => { if (!host.cardIsTurned()) clickNeighbourTab($('tile-tabs'), 1); } } },
    { key: 'f', label: 'F', card: { text: 'Turn the card (Fingerprint)', run: host.turnCard } },
    { key: 'r', label: 'R', table: { text: 'Regular Season', run: click('type-rs') } },
    { key: 'p', label: 'P', table: { text: 'Playoffs', run: click('type-po') } },
    { key: 'k', label: 'K', table: { text: 'Switch between Rank and Percentile', run: () => clickOtherRankButton('[data-rank-mode]') },
      card: { text: 'Switch between Rank and Percentile', run: () => { if (!host.cardShowsStandouts()) clickOtherRankButton('[data-tile-mode]'); } } },   // the Standouts view hides that switch
    { key: 'c', label: 'C', table: { text: 'Open the column picker', run: () => { $('picker-btn').click(); $('picker-btn').focus(); } } },   // focus on the button, so Tab walks into the open picker
    { key: 'm', label: 'M', table: { text: 'Multi seasons on or off', run: click('multi-switch') } },
    { key: 'b', label: 'B', table: { text: 'Best X seasons on or off', run: click('best-x-switch') } },
    { key: 'g', label: 'G', table: { text: 'Glossary, at this tab', run: () => location.assign(`glossary.html#${tabSectionId(host.currentTabIndex())}`) } },
    { key: 't', label: 'T', table: { text: 'Switch theme', run: click('theme') } },
    { key: 'escape', label: 'Esc', table: { text: 'Close what is open' }, card: { text: 'Turn the card back, or close it' } },
  ];
}

// `host` is what the shortcuts share with the stats page (main.js): `phone` (the phone breakpoint's MediaQueryList), `cardIsOpen()`,
// `cardShowsStandouts()`, `cardIsTurned()`, `turnCard()` and `currentTabIndex()`, the position of the tab on screen in the manifest's tab list.
export function setUpShortcuts(host) {
  const overlay = setUpShortcutsOverlay(host.phone);
  const shortcuts = buildShortcuts(host, overlay.open);
  overlay.fill(shortcuts);

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const cardIsOpen = host.cardIsOpen();
    if (visitorIsTyping(event.target) || focusIsInATooltip(event.target) || aPopupIsOpen(cardIsOpen)) return;
    const shortcut = shortcuts.find(({ key }) => key === event.key?.toLowerCase());   // a browser's autofill sends key presses without a key
    const action = (cardIsOpen ? shortcut?.card : shortcut?.table)?.run;
    if (!action) return;
    event.preventDefault();
    action();
  });
}
