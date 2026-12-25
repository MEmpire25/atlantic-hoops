// What the glossary search finds: which entries match what was typed, and in which of two groups. Plain functions over a list of
// items { id, name, text } (one per entry, compact line and text block of the glossary page, in page order), so they work without a page.
//
// The rule, in one place:
//   - Typed text and item text are both written the way the player search writes names (text.js, normalizeForSearch): no case, accents,
//     dots or apostrophes; a hyphen is a space. A query needs MIN_QUERY_LENGTH characters and at least one letter or digit.
//   - A "word start" is the start of the text or a place right after a character that is not a letter or a digit, so "off" starts a word
//     in "On/Off" and "position" in "(position".
//   - Group 1, by name: the whole query, spaces and all, starts at a word start of the item's name ("net rat" finds "On/Off Net Rating").
//   - Group 2, by text: not in group 1, and every word of the query starts a word somewhere in the name and text together,
//     in any order. The name is part of the text so that "score defense" finds D-Score.
// Both groups keep the order of the page.
import { normalizeForSearch } from './text.js?v=8ede3f750a';

// A single letter would match most of the page.
export const MIN_QUERY_LENGTH = 2;

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

// The items with their name and text written like a query, done once so a keystroke only compares strings.
export function prepareItems(items) {
  return items.map((item) => ({ ...item, searchName: normalizeForSearch(item.name), searchText: normalizeForSearch(`${item.name} ${item.text}`) }));
}

// What was typed, written like the items. Runs of spaces collapse and the ends are trimmed.
export function normalizeQuery(typed) {
  return normalizeForSearch(typed).replace(/\s+/g, ' ').trim();
}

function hasWordStart(text, phrase) {
  for (let from = text.indexOf(phrase); from !== -1; from = text.indexOf(phrase, from + 1)) {
    if (from === 0 || !LETTER_OR_DIGIT.test(text[from - 1])) return true;
  }
  return false;
}

// `query` comes from normalizeQuery. Returns { byName, byText }, each a list of the matching ids in page order. A query too short, or
// made of punctuation only, finds nothing (a typed "." is not a search).
export function findEntries(preparedItems, query) {
  if (query.length < MIN_QUERY_LENGTH || !LETTER_OR_DIGIT.test(query)) return { byName: [], byText: [] };
  const words = query.split(' ');
  const byName = [];
  const byText = [];
  for (const item of preparedItems) {
    if (hasWordStart(item.searchName, query)) byName.push(item.id);
    else if (words.every((word) => hasWordStart(item.searchText, word))) byText.push(item.id);
  }
  return { byName, byText };
}
