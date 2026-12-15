// What the player search finds: which names match what was typed, in what order, which letters to put in bold and the seasons span to show
// beside each name. Plain functions over the player index (data.js, loadPlayerIndex), so they work without a page.
import { normalizeForSearch } from './text.js?v=90da575ac8';
import { endYear } from './best-x-copy.js?v=90da575ac8';

// Fewer letters would match half the league. Counted after normalising, so "p." is one letter and "." is none.
export const MIN_QUERY_LENGTH = 2;

// The index with every name written the way a query is (text.js), done once so a keystroke only compares strings.
export function prepareIndex(index) {
  return { ...index, searchNames: index.name.map(normalizeForSearch) };
}

// What was typed, written like the names. Runs of spaces collapse and the ends are trimmed, so "mike  ja " finds "Mike James".
export function normalizeQuery(typed) {
  return normalizeForSearch(typed).replace(/\s+/g, ' ').trim();
}

// Where the query starts a word of the name, or -1. A word starts at the name's beginning or after a space (a hyphen became one), so
// "jam" finds "LeBron James" but not "Amen Thompson". The query may run on into the next words: "mike ja" finds "Mike James".
function wordStartOf(query, searchName) {
  for (let from = searchName.indexOf(query); from !== -1; from = searchName.indexOf(query, from + 1)) {
    if (from === 0 || searchName[from - 1] === ' ') return from;
  }
  return -1;
}

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Most regular seasons first. Equal counts go alphabetically by searchable name (so "Jokić" sorts as "Jokic"), then by EntityId.
function comparePlayers(index) {
  return (a, b) => index.rsSeasons[b.row] - index.rsSeasons[a.row]
    || compareText(index.searchNames[a.row], index.searchNames[b.row])
    || index.id[a.row] - index.id[b.row];
}

// The letters of the shown name that were typed: [start, end) in the real name. The searchable name lost its dots and apostrophes and its
// accents, so its positions are carried back by walking the real name one character at a time with the same rule.
function markedRange(name, matchStart, matchEnd) {
  let start = null;
  let end = null;
  let searchable = 0;   // how far into the searchable name this character is
  let shown = 0;        // and into the real name
  for (const character of name) {
    const width = normalizeForSearch(character).length;
    if (width > 0 && searchable === matchStart) start = shown;
    searchable += width;
    if (width > 0 && searchable === matchEnd) end = shown + character.length;
    shown += character.length;
  }
  return [start, end];
}

// "’04–’27", or "’18" for a single season: the end years of the first and last season, like the Best X Seasons cell. A player with no regular
// season on the site (one exists) shows the playoff span. An active player's last season is the latest on the site.
function seasonsSpan(index, row) {
  const [first, last] = index.rs[row] ?? index.po[row];
  return first === last ? endYear(first) : `${endYear(first)}–${endYear(last)}`;
}

// The players whose name has a word starting with `query` (from normalizeQuery, at least MIN_QUERY_LENGTH long): how many there are in all,
// and the first `limit` of them in order, each as { entityId, name, span, mark }.
export function findPlayers(index, query, limit) {
  const matches = [];
  index.searchNames.forEach((searchName, row) => {
    const start = wordStartOf(query, searchName);
    if (start !== -1) matches.push({ row, start });
  });
  matches.sort(comparePlayers(index));
  const hits = matches.slice(0, limit).map(({ row, start }) => ({
    entityId: index.id[row],
    name: index.name[row],
    span: seasonsSpan(index, row),
    mark: markedRange(index.name[row], start, start + query.length),
  }));
  return { total: matches.length, hits };
}
