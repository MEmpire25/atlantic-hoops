// The category tabs: a tab row on desktop and a dropdown on phones (CSS shows one of them). The elements are created
// once from the manifest; after that only their state is updated, so keyboard focus is never lost.
import { escapeHtml } from './text.js?v=b381fad69f';
import { tabIsEmpty } from './columns.js?v=b381fad69f';
import { markWhileHiddenOnRight } from './edge-fade.js?v=b381fad69f';

// `idPrefix` keeps the button ids unique when a second tab row exists (the player tile has its own). A tab may carry `icon` (markup): its
// button then shows the icon instead of the name, is named by the name for screen readers and on hover, and is never marked as empty.
export function buildTabs(tabsRow, tabSelect, tabs, idPrefix) {
  tabsRow.innerHTML = tabs.map((tab, index) => {
    const iconAttributes = tab.icon ? ` aria-label="${escapeHtml(tab.name)}" title="${escapeHtml(tab.name)}"` : '';
    return `<button type="button" role="tab" id="${idPrefix}-${index}" class="tab" data-tab="${escapeHtml(tab.name)}"${iconAttributes}></button>`;
  }).join('');
  tabSelect.innerHTML = tabs.map((tab) => `<option value="${escapeHtml(tab.name)}"></option>`).join('');
  // The tab row sits inside a scrolling box (its parent). While tabs are hidden past that box's right edge the row fades out there;
  // a tab's own width can change too (the "∅" flag).
  markWhileHiddenOnRight(tabsRow.parentElement, tabsRow, 'has-more-tabs', [...tabsRow.children]);
}

// Arrow keys move between the tabs of a row (only the active tab is in the Tab order).
export function wireTabKeys(tabsRow, tabs, getActiveName, selectTab) {
  tabsRow.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.name === getActiveName());
    const next = (index + step + tabs.length) % tabs.length;
    selectTab(tabs[next].name);
    tabsRow.children[next].focus();
  });
}

// Marks the active tab and the tabs with no data in this season ("Explain"): they stay in the bar but are dimmed.
export function updateTabs(tabsRow, tabSelect, tabs, activeName, emptyKeys) {
  tabs.forEach((tab, index) => {
    const isActive = tab.name === activeName;
    const isEmpty = !tab.icon && tabIsEmpty(tab, emptyKeys);
    const button = tabsRow.children[index];
    button.className = `tab${tab.icon ? ' tab-icon' : ''}${isActive ? ' is-active' : ''}${isEmpty ? ' is-empty' : ''}`;
    button.setAttribute('aria-selected', String(isActive));
    button.tabIndex = isActive ? 0 : -1;   // roving tabindex: Tab reaches the active tab, arrows move between tabs
    button.innerHTML = (tab.icon ?? escapeHtml(tab.name)) + (isEmpty
      ? '<span class="tab-flag" aria-hidden="true"> ∅</span><span class="sr-only"> (no data this season)</span>'
      : '');
    tabSelect.options[index].textContent = tab.name + (isEmpty ? ' ∅ (no data this season)' : '');
    if (isActive) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  tabSelect.value = activeName;
}
