// The player search. A magnifier button in the masthead opens a field; typing lists the players whose name has a word starting with the
// typed letters (up to 8, 5 on a phone), and picking one opens that player's card. The flow, top to bottom:
//   first open -> load the player index (data.js) -> typing -> findPlayers (player-search-match.js) -> draw the list -> pick -> host.openPlayer
// It is separate from the stats table's own name filter: that one narrows the rows on screen, this one finds any player of any season.
//
// `host` is what the search shares with the stats page (main.js): `phone`, the phone breakpoint's MediaQueryList, and
// `openPlayer(entityId, returnFocusTo)`, which opens the player's card.
import { loadPlayerIndex } from './data.js?v=08533f30d9';
import { prepareIndex, normalizeQuery, findPlayers, MIN_QUERY_LENGTH } from './player-search-match.js?v=08533f30d9';

const LIST_LIMIT = 8;
const PHONE_LIST_LIMIT = 5;   // so the list fits above a phone's keyboard

const $ = (id) => document.getElementById(id);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function setUpPlayerSearch(host) {
  const root = $('ps');
  const toggle = $('ps-toggle');
  const pop = $('ps-pop');
  const scrim = $('ps-scrim');
  const input = $('ps-input');
  const clearButton = $('ps-clear');
  const drop = $('ps-drop');
  const list = $('ps-list');
  const note = $('ps-note');
  const status = $('ps-status');
  let isOpen = false;
  let loadState = 'idle';   // idle | loading | ready | error
  let index = null;         // the prepared player index, once loaded
  let hits = [];            // the players in the list on screen, in order
  let highlighted = -1;     // the line Enter would open

  // ---------- loading ----------
  // The index is fetched when the search is first opened, not with the page: most visitors never use it.
  async function ensureIndexLoaded() {
    if (loadState === 'loading' || loadState === 'ready') return;
    loadState = 'loading';
    try {
      index = prepareIndex(await loadPlayerIndex());
      loadState = 'ready';
    } catch (error) {
      loadState = 'error';
    }
    render();
  }

  // ---------- drawing ----------
  function optionFor(hit, position) {
    const [markStart, markEnd] = hit.mark;
    const name = element('span', 'ps-name');
    name.append(hit.name.slice(0, markStart), element('b', '', hit.name.slice(markStart, markEnd)), hit.name.slice(markEnd));
    const option = element('li', 'ps-opt');
    option.id = `ps-opt-${position}`;
    option.setAttribute('role', 'option');
    option.dataset.position = position;
    option.append(name, element('span', 'ps-years', hit.span));
    return option;
  }

  // One line under the list (or instead of it): the count, "No match found", or the loading state. The error state has its own button.
  function drawNote(kind, text) {
    note.className = kind ? `ps-note ps-note--${kind}` : 'ps-note';
    note.replaceChildren(text);
    note.hidden = false;
  }

  function drawError() {
    note.className = 'ps-note ps-note--error';
    const retry = element('button', 'link-btn', 'Try again');
    retry.type = 'button';
    retry.dataset.retry = '';
    note.replaceChildren(element('b', '', 'Could not load the player list.'), retry);
    note.hidden = false;
  }

  function highlight(position) {
    highlighted = position;
    [...list.children].forEach((option, at) => option.setAttribute('aria-selected', String(at === position)));
    if (position >= 0) {
      input.setAttribute('aria-activedescendant', `ps-opt-${position}`);
      list.children[position].scrollIntoView({ block: 'nearest' });   // inside a short window the list scrolls
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function clearList() {
    hits = [];
    list.replaceChildren();
    list.hidden = true;
    note.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  }

  // Draws the answer to a query that is long enough to search, whatever state the index is in. Returns the sentence for the screen reader,
  // which cannot see the layout.
  function drawAnswer(query) {
    if (loadState === 'error') {
      drawError();
      return 'Could not load the player list.';
    }
    if (loadState !== 'ready') {
      drawNote('', 'Loading players…');
      return 'Loading players…';
    }
    const found = findPlayers(index, query, host.phone.matches ? PHONE_LIST_LIMIT : LIST_LIMIT);
    hits = found.hits;
    if (hits.length === 0) {
      drawNote('', 'No match found');
      return 'No match found';
    }
    list.replaceChildren(...hits.map(optionFor));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (found.total > hits.length) drawNote('count', `${hits.length} of ${found.total} · keep typing`);
    return `${found.total} ${found.total === 1 ? 'player' : 'players'}. Use the up and down arrow keys, then Enter.`;
  }

  // Everything on screen follows from three things: whether the search is open, what was typed and the state of the index. The first
  // line is always highlighted after a redraw, so Enter (or a phone's Go key) opens the most likely player.
  function render() {
    clearButton.hidden = input.value === '';
    const query = normalizeQuery(input.value);
    const searching = isOpen && query.length >= MIN_QUERY_LENGTH;
    drop.hidden = !searching;
    clearList();
    status.textContent = searching ? drawAnswer(query) : '';
    highlight(hits.length ? 0 : -1);
  }

  // ---------- opening, closing, picking ----------
  // A phone's bar covers the masthead and must be at least as tall as it, so the bar's rule lands on the masthead's rule while the list is
  // empty. The masthead's own rule is the page's, not the bar's copy of it.
  function measureMasthead() {
    const mastheadRule = document.querySelector('.top > .double-rule');
    const height = mastheadRule.getBoundingClientRect().bottom + window.scrollY;
    pop.style.setProperty('--ps-masthead-height', `${height}px`);
  }

  // A phone's keyboard covers part of the window. The bar is moved to, and sized to, the part that stays visible, so the list scrolls
  // above the keys instead of sliding under them.
  function fitToVisibleArea() {
    pop.style.setProperty('--ps-visible-top', `${window.visualViewport.offsetTop}px`);
    pop.style.setProperty('--ps-visible-height', `${window.visualViewport.height}px`);
  }

  function open() {
    isOpen = true;
    pop.hidden = false;
    scrim.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    measureMasthead();
    fitToVisibleArea();
    ensureIndexLoaded();
    input.focus();
    input.select();   // what was typed last time is replaced by typing
    render();
  }

  function close(returnFocus) {
    if (!isOpen) return;
    isOpen = false;
    pop.hidden = true;
    scrim.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    render();
    if (returnFocus) toggle.focus();
  }

  function pick(position) {
    const { entityId } = hits[position];
    input.value = '';   // the card is the answer; the next search starts empty
    close(false);
    host.openPlayer(entityId, toggle);   // closing the card gives focus back to the magnifier
  }

  // ---------- events ----------
  // The dimmed area on a phone is not part of the search, though it sits in the same markup.
  const isInsideSearch = (node) => pop.contains(node) || toggle.contains(node);

  function moveHighlight(step) {
    if (hits.length) highlight((highlighted + step + hits.length) % hits.length);
  }

  input.addEventListener('input', render);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (hits.length) event.preventDefault();   // the caret stays where it is
      moveHighlight(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && highlighted >= 0) {
      event.preventDefault();
      pick(highlighted);
    }
  });
  // Esc closes the search from any control inside it (the field, the clear button, Cancel), keeping the text for next time.
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    close(true);
  });

  list.addEventListener('mousemove', (event) => {
    const option = event.target.closest('.ps-opt');
    if (option && Number(option.dataset.position) !== highlighted) highlight(Number(option.dataset.position));
  });
  list.addEventListener('click', (event) => {
    const option = event.target.closest('.ps-opt');
    if (option) pick(Number(option.dataset.position));
  });
  note.addEventListener('click', (event) => {
    if (!event.target.closest('[data-retry]')) return;
    ensureIndexLoaded();
    render();
    input.focus();
  });

  clearButton.addEventListener('click', () => {
    input.value = '';
    render();
    input.focus();
  });
  toggle.addEventListener('click', () => { if (isOpen) close(true); else open(); });
  $('ps-cancel').addEventListener('click', () => close(true));

  // Pressing anything in the search except the field itself must not take focus from the field, or the list would close before the click
  // arrived (Safari does not focus a button that is clicked).
  root.addEventListener('mousedown', (event) => { if (event.target !== input) event.preventDefault(); });
  // The search closes when the visitor leaves it: Tab out, or a click on the page or the dimmed area. A window that merely loses focus keeps it.
  root.addEventListener('focusout', (event) => {
    if (isOpen && document.hasFocus() && !isInsideSearch(event.relatedTarget)) close(false);
  });
  document.addEventListener('mousedown', (event) => { if (isOpen && !isInsideSearch(event.target)) close(false); });

  // "/" opens the search from anywhere on the page, unless the visitor is typing in a field or the player card is open over the page.
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input, textarea, select, [contenteditable]') || toggle.closest('[inert]')) return;
    event.preventDefault();   // the slash is not typed into the field that is about to open
    open();
  });

  host.phone.addEventListener('change', render);   // the list holds 8 players on a computer and 5 on a phone
  window.visualViewport.addEventListener('resize', fitToVisibleArea);
  window.visualViewport.addEventListener('scroll', fitToVisibleArea);
}
