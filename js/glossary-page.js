// Glossary page. One section per stats tab, in tab order. Columns with a glossary text get a full entry; the others
// (the self-evident ones) are listed compactly with their tooltip. Every column has an anchor, so every header
// tooltip on the stats page can link to the right place. All text comes from glossary.json.
import { loadManifest, loadGlossary } from './data.js?v=e1869e96ca';
import { indexColumnsByKey, indexBannerTitles } from './columns.js?v=e1869e96ca';
import { addRoleLabels, columnLabel } from './column-label.js?v=e1869e96ca';
import { escapeHtml, glossaryTextHtml, glossaryTextPlain, columnAnchorId, tabSectionId } from './text.js?v=e1869e96ca';
import { MULTI_GLOSSARY, MULTI_ANCHOR } from './multi-copy.js?v=e1869e96ca';
import { BEST_X_GLOSSARY, BEST_X_ANCHOR } from './best-x-copy.js?v=e1869e96ca';
import { AVERAGE_GLOSSARY, AVERAGE_ANCHOR } from './average-copy.js?v=e1869e96ca';
import { setUpSectionIndex } from './glossary-index.js?v=e1869e96ca';
import { setUpGlossarySearch } from './glossary-search.js?v=e1869e96ca';

// The websites of the third-party sources. A column's credit text (as published in glossary.json) is linked to its site when it
// is listed here; any other credit stays plain text.
const CREDIT_LINKS = {
  'Ben Taylor (Thinking Basketball)': 'https://www.thinkingbasketball.net/',
};

function creditHtml(credit) {
  const url = CREDIT_LINKS[credit];
  return url ? `<a href="${url}" target="_blank" rel="noopener">${escapeHtml(credit)}</a>` : escapeHtml(credit);
}

function entryHtml(column, text, bannerTitle) {
  return `<article class="entry" id="${columnAnchorId(column.key)}">` +
    `<h3 class="term">${escapeHtml(column.name)}${bannerTitle ? `<span class="group-name">${escapeHtml(bannerTitle)}</span>` : ''}</h3>` +
    `<div class="def"><p>${glossaryTextHtml(text.glossary)}</p>` +
    (text.how_to_read ? `<p class="read"><b>How to read</b> ${escapeHtml(text.how_to_read)}</p>` : '') +
    (text.credit ? `<p class="read credit"><b>Source</b> ${creditHtml(text.credit)}</p>` : '') +
    '</div></article>';
}

function compactItemHtml(column, text) {
  return `<li id="${columnAnchorId(column.key)}"><b>${escapeHtml(columnLabel(column))}</b> ${escapeHtml(text.tooltip)}</li>`;
}

// The columns arrive in the order of the stats table's tab, so each section opens with its headline metric. Filtering keeps that order.
function splitByGlossaryText(columns, glossary) {
  return {
    withEntry: columns.filter((column) => glossary.entries[column.key].glossary),
    withoutEntry: columns.filter((column) => !glossary.entries[column.key].glossary),
  };
}

function sectionHtml(id, title, tabName, columns, glossary, bannerTitles) {
  const { withEntry, withoutEntry } = splitByGlossaryText(columns, glossary);
  const statsLink = tabName ? `<a href="index.html?tab=${encodeURIComponent(tabName)}">View on the stats page \u2192</a>` : '';
  return `<section class="glossary-section" id="${id}"><h2>${escapeHtml(title)}${statsLink}</h2>` +
    withEntry.map((column) => entryHtml(column, glossary.entries[column.key], bannerTitles.get(column.key))).join('') +
    (withoutEntry.length
      ? `<h3 class="compact-title">Also in this section</h3><ul class="compact">${withoutEntry.map((column) => compactItemHtml(column, glossary.entries[column.key])).join('')}</ul>`
      : '') +
    '</section>';
}

// The text of a mode (Multi, then Best X) and of the Average row, after the column sections. Not a column entry: the mode's switch tooltip
// and the Seasons tooltips (or the Average label's) link to its anchor.
function modeGlossaryHtml(anchor, text) {
  return `<div class="multi-glossary glossary-section" id="${anchor}"><h2>${escapeHtml(text.title)}</h2>` +
    text.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('') +
    '</div>';
}

// What the search looks through: one item per entry, compact line and text block, in the order they stand on the page, with the words
// that are on screen for it (not its tooltip, which only the table shows).
function searchItemsOfSection(columns, glossary, bannerTitles) {
  const { withEntry, withoutEntry } = splitByGlossaryText(columns, glossary);
  const entryItems = withEntry.map((column) => {
    const { glossary: definition, how_to_read: howToRead, credit } = glossary.entries[column.key];
    return { id: columnAnchorId(column.key), name: columnLabel(column), text: [bannerTitles.get(column.key), glossaryTextPlain(definition), howToRead, credit].filter(Boolean).join(' ') };
  });
  const compactItems = withoutEntry.map((column) => ({ id: columnAnchorId(column.key), name: columnLabel(column), text: glossary.entries[column.key].tooltip }));
  return [...entryItems, ...compactItems];
}

function searchItemOfTextBlock(anchor, text) {
  return { id: anchor, name: text.title, text: text.paragraphs.join(' ') };
}

// Jump to the entry named in the link and highlight it. The browser only does this itself for ids that exist when the
// page loads (and its :target highlight is unreliable then), but the entries are created after the data arrives.
// The web fonts change the height of everything above the entry when they arrive, so the page scrolls again then. The first
// scroll comes first on purpose: it forces the layout that starts the font downloads, which makes fonts.ready wait for them.
// The index keeps marked the section that holds the linked entry (or the linked section itself), as after a click on the index:
// an entry in the last stretch of the page would otherwise be marked as a later section, because the page ends before it.
function scrollToLinkedEntry(holdSectionAfterLanding) {
  const linked = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (!linked) return;
  linked.classList.add('is-linked');
  const scrollToLinked = () => {
    linked.scrollIntoView();
    holdSectionAfterLanding(linked.closest('.glossary-section').id);
  };
  scrollToLinked();
  document.fonts.ready.then(scrollToLinked);
}

async function start() {
  const [manifest, glossary] = await Promise.all([loadManifest(), loadGlossary()]);
  const columnsByKey = indexColumnsByKey(manifest);
  const bannerTitles = indexBannerTitles(glossary);
  addRoleLabels(manifest, glossary);

  // A column used in two tabs (NonHeave3P%) is described once, in the first tab that has it.
  const placed = new Set();
  const sections = manifest.tabs.map((tab, index) => {
    const columns = tab.columns.map(({ key }) => columnsByKey.get(key)).filter((column) => !placed.has(column.key));
    columns.forEach((column) => placed.add(column.key));
    return { id: tabSectionId(index), title: tab.name, tabName: tab.name, columns };
  });
  sections.push({
    id: 'section-all-tables',
    title: 'Shown on every tab',
    tabName: null,
    columns: manifest.base_columns.map((key) => columnsByKey.get(key)),
  });

  document.getElementById('sections').innerHTML = sections
    .map((section) => sectionHtml(section.id, section.title, section.tabName, section.columns, glossary, bannerTitles)).join('') +
    modeGlossaryHtml(MULTI_ANCHOR, MULTI_GLOSSARY) + modeGlossaryHtml(BEST_X_ANCHOR, BEST_X_GLOSSARY) + modeGlossaryHtml(AVERAGE_ANCHOR, AVERAGE_GLOSSARY);
  // The index and the search need each other: a jump from the index ends the search, and the search tells the index when the sections
  // are hidden by results (so it marks none) or back.
  const sectionIndex = setUpSectionIndex([...sections, { id: MULTI_ANCHOR, title: MULTI_GLOSSARY.title }, { id: BEST_X_ANCHOR, title: BEST_X_GLOSSARY.title },
    { id: AVERAGE_ANCHOR, title: AVERAGE_GLOSSARY.title }], () => search.leaveSearch());
  const search = setUpGlossarySearch([
    ...sections.flatMap((section) => searchItemsOfSection(section.columns, glossary, bannerTitles)),
    searchItemOfTextBlock(MULTI_ANCHOR, MULTI_GLOSSARY), searchItemOfTextBlock(BEST_X_ANCHOR, BEST_X_GLOSSARY), searchItemOfTextBlock(AVERAGE_ANCHOR, AVERAGE_GLOSSARY),
  ], { onModeChange: sectionIndex.markCurrentSection });
  scrollToLinkedEntry(sectionIndex.holdSectionAfterLanding);
}

start().catch(() => {
  document.getElementById('sections').textContent = 'Could not load the glossary. Check your connection and reload the page.';
});
