// The glossary's search box. Typing replaces the sections with copies of the entries that match (names first, then entries that only
// mention the words); clearing the box brings the sections back, with the page where it was. The flow, top to bottom:
//   typing -> findEntries (glossary-search-match.js) -> copy the matching entries into the results -> show them instead of the sections
// On a computer the box sits at the top of the index column. On a phone it sits in the "Jump to" bar, behind a magnifier button that
// opens it over the bar (the bar keeps its height).
//
// `items` are the searchable entries (see glossary-search-match.js). `onModeChange` is called after the results or the sections have
// been put on screen, so the section index can mark (or stop marking) the section in view.
import { prepareItems, normalizeQuery, findEntries, MIN_QUERY_LENGTH } from './glossary-search-match.js?v=e1869e96ca';

const PHONE_QUERY = '(max-width: 640px)';   // keep in step with the phone breakpoint in site.css

const $ = (id) => document.getElementById(id);

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// A copy of an entry for the results. It must not keep the entry's id (the page needs it to be unique: header tooltips link to it), nor the
// highlight a tooltip link left on the original. A compact line is a list item, so it gets a list of its own.
function resultCopy(id) {
  const copy = $(id).cloneNode(true);
  copy.removeAttribute('id');
  copy.classList.remove('is-linked');
  if (copy.tagName !== 'LI') return copy;
  const list = element('ul', 'compact');
  list.append(copy);
  return list;
}

export function setUpGlossarySearch(items, { onModeChange }) {
  const preparedItems = prepareItems(items);
  const field = $('gs');
  const input = $('gs-input');
  const clearButton = $('gs-clear');
  const toggle = $('gs-toggle');
  const sections = $('sections');
  const results = $('gs-results');
  const status = $('gs-status');
  const jumpBar = document.querySelector('.jump-bar');
  const jumpPicker = jumpBar.querySelector('.jump-picker');
  const indexColumn = document.querySelector('.glossary-index');
  const phone = window.matchMedia(PHONE_QUERY);
  let scrollBeforeResults = null;   // where the page was when the results replaced it; null while the sections are shown

  // ---------- results and sections ----------
  function showResults({ byName, byText }) {
    const total = byName.length + byText.length;
    const count = total === 0 ? 'No entry found' : `${total} ${total === 1 ? 'entry' : 'entries'}`;
    // The divider only explains the second group, so it is not drawn when one of the groups is empty.
    const divider = byName.length && byText.length ? [element('p', 'gs-divider', 'Also mentioned in')] : [];
    results.replaceChildren(element('p', 'gs-count', count), ...byName.map(resultCopy), ...divider, ...byText.map(resultCopy));
    status.textContent = count;
    if (scrollBeforeResults === null) {
      scrollBeforeResults = window.scrollY;
      sections.hidden = true;
      results.hidden = false;
      window.scrollTo(0, 0);   // read the results from their first line, not from wherever the long sections had been scrolled to
      onModeChange();
    }
  }

  function showSections() {
    if (scrollBeforeResults === null) return;
    results.hidden = true;
    results.replaceChildren();
    status.textContent = '';
    sections.hidden = false;
    window.scrollTo(0, scrollBeforeResults);
    scrollBeforeResults = null;
    onModeChange();
  }

  function search() {
    clearButton.hidden = input.value === '';
    const query = normalizeQuery(input.value);
    if (query.length < MIN_QUERY_LENGTH) showSections();
    else showResults(findEntries(preparedItems, query));
  }

  // ---------- the field ----------
  // The field lives in the index column on a computer and in the "Jump to" bar on a phone: the one box, moved when the window
  // crosses the phone breakpoint.
  function placeField() {
    if (phone.matches) jumpBar.append(field);
    else indexColumn.prepend(field);
  }

  // While the field is open on a phone it is drawn over the bar's own controls. They are made inert so that Tab and Shift+Tab cannot
  // land on something the visitor cannot see.
  function setCoveredControlsInert(inert) {
    toggle.inert = inert;
    jumpPicker.inert = inert;
  }

  function openField() {
    jumpBar.classList.add('is-searching');
    toggle.setAttribute('aria-expanded', 'true');
    setCoveredControlsInert(true);
  }

  function closeField() {
    jumpBar.classList.remove('is-searching');
    toggle.setAttribute('aria-expanded', 'false');
    setCoveredControlsInert(false);
  }

  function focusField() {
    if (phone.matches) openField();
    input.focus();
    input.select();
  }

  function clearText() {
    input.value = '';
    search();
  }

  // Cancel on a phone, and a jump to a section from the index: the page as it was, with the field closed.
  function leaveSearch() {
    clearText();
    closeField();
  }

  // ---------- events ----------
  input.addEventListener('input', search);
  clearButton.addEventListener('click', () => {
    clearText();
    input.focus();
  });
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (!phone.matches) {
      clearText();
      return;
    }
    leaveSearch();
    toggle.focus();
  });
  $('gs-cancel').addEventListener('click', () => {
    leaveSearch();
    toggle.focus();
  });
  toggle.addEventListener('click', focusField);

  // "/" goes to the box from anywhere on the page, unless the visitor is typing in a field.
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.preventDefault();   // the slash is not typed into the box that is about to take focus
    focusField();
  });

  // Crossing the breakpoint ends the search: the box changes place and the layout around it changes shape.
  phone.addEventListener('change', () => {
    leaveSearch();
    placeField();
  });
  placeField();

  return { leaveSearch };
}
