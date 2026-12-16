// Small text helpers shared by both pages.

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (character) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
  ));
}

// Lower-case, accent-free and punctuation-free, so "jokic" finds "Jokić", "pj tucker" finds "P.J. Tucker" and "oneal"
// finds "O'Neal". Dots and apostrophes vanish (people type "pj", "oneal"); a hyphen becomes a space so that both
// "gilgeous alexander" and "gilgeous-alexander" find "Shai Gilgeous-Alexander". Names and queries both pass through here.
export function normalizeForSearch(text) {
  return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[.'’]/g, '')
    .replace(/-/g, ' ')
    .toLowerCase();
}

// Column keys contain characters such as % + / : that are awkward in URLs and ids, so every character that is not a
// letter or digit becomes _<hex>_. The result is unique per key and safe in a "#col-..." link.
export function columnAnchorId(key) {
  const safe = key.replace(/[^A-Za-z0-9]/g, (character) => `_${character.charCodeAt(0).toString(16)}_`);
  return `col-${safe}`;
}

export function glossaryLink(key) {
  return `glossary.html#${columnAnchorId(key)}`;
}

// The glossary's section for the stats tab at `tabIndex` (manifest order), as the glossary page numbers its sections.
export function tabSectionId(tabIndex) {
  return `section-${tabIndex}`;
}
