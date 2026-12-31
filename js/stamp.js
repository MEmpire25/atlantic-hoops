// The stamp bar under the stats table and at the bottom of the player card: it says what the table on screen shows, so a screenshot of it
// always carries its own context. Pure text-building; main.js and player-tile.js keep the state. The words are the table's own (tab, season, season type, filters), never
// how a number is made. The stamp names only what differs from the default view: the Regular Season, the minutes floor the data sets itself
// and the sort (the column header says it) are never named.
import { ageRangeText } from './filters.js?v=ed8fd9ae50';
import { seasonAndTypeText } from './caption.js?v=ed8fd9ae50';

const UPDATED_FORMAT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });   // UTC, like the masthead: every visitor sees the same day

const updatedText = (dataDate) => `updated ${UPDATED_FORMAT.format(new Date(dataDate))}`;   // dataDate: "YYYY-MM-DD", the day the data was taken

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// The season and, in the playoffs only, the season type: "2026-27" or "2025-26 Playoffs".
const seasonPart = (seasonLabel, typeName) => (typeName === 'Playoffs' ? seasonAndTypeText(seasonLabel, typeName) : seasonLabel);

// The filters in short form, in a fixed order. A name search is quoted as typed.
function filterParts(filters, multi) {
  const total = multi ? ' in total' : '';
  const parts = [];
  if (filters.search.trim()) parts.push(`“${filters.search.trim()}”`);
  if (filters.pos) parts.push(`Pos ${filters.pos}`);
  if (filters.team) parts.push(`Team ${filters.team}`);
  if (filters.ageMin !== null || filters.ageMax !== null) parts.push(`age ${ageRangeText(filters)}`);
  if (filters.minSeasons > 1) parts.push(`min ${plural(filters.minSeasons, 'season')}`);
  if (filters.minGp !== null) parts.push(`min ${filters.minGp} GP${total}`);
  return parts;
}

// The words of the stamp bar under the table, as a list of parts (the renderer keeps each part on one line and puts a dot between them).
// `s`: tabName, seasonLabel (one season, Multi's span or "N seasons", or "Best 5 seasons"), typeName, multi (seasons are combined),
// windowSize (Best X only, else null), seasonCount, percentile (the numbers beside the values are percentiles), filters, compare,
// comparedCount (null until the table is ready), columnFilterParts (one text per column filter, already worded: see column-filters.js), dataDate.
export function stampText(s) {
  const parts = [s.tabName];
  if (s.windowSize) {
    parts.push(s.seasonLabel);   // "Best 5 seasons", then "Playoffs" as a part of its own
    if (s.typeName === 'Playoffs') parts.push(s.typeName);
  } else if (s.multi) {
    parts.push(`Multi ${seasonPart(s.seasonLabel, s.typeName)}`);
    if (!s.seasonLabel.endsWith('seasons')) parts.push(plural(s.seasonCount, 'season'));   // a "3 seasons" label already says it
  } else {
    parts.push(seasonPart(s.seasonLabel, s.typeName));
  }
  if (s.percentile) parts.push('percentiles');
  if (s.compare) parts.push(s.comparedCount === null ? 'compare view' : `${plural(s.comparedCount, 'player')} compared`);
  parts.push(...filterParts(s.filters, s.multi));
  if (s.filters.minMp !== null) parts.push(`min ${s.filters.minMp} MP${s.multi ? ' in total' : ''}`);   // only a minimum the visitor typed
  parts.push(...s.columnFilterParts);
  parts.push(updatedText(s.dataDate));
  return parts;
}

// The words of the player card's stamp bar: ["LeBron James", "Impact", "Playoffs", "percentiles", "updated 23 Nov 2026"]. The Playoffs are named
// only when shown, "percentiles" only while the numbers beside the values are percentiles. `s`: playerName, tabName, typeName, percentile
// (true or false), dataDate.
export function playerStampText(s) {
  const parts = [s.playerName, s.tabName];
  if (s.typeName === 'Playoffs') parts.push(s.typeName);
  if (s.percentile) parts.push('percentiles');
  parts.push(updatedText(s.dataDate));
  return parts;
}

// The same for the card's Standouts view and its back: ["Nikola Jokić", "Standouts", "2025-26", "updated 16 Dec 2026"]. `s`: playerName,
// viewName, seasonLabel, typeName, dataDate.
export function standoutsStampText(s) {
  return [s.playerName, s.viewName, seasonPart(s.seasonLabel, s.typeName), updatedText(s.dataDate)];
}

// ---------- drawing the parts ----------
// Visitor text (the name search) is in the parts, so they are always written as text, never as HTML.

// One .stamp-part per part, with a .stamp-dot between them. The dot before the first part is the markup's .stamp-sep, so the element's own text starts clean.
export function fillStampState(element, parts) {
  const nodes = parts.flatMap((text, index) => {
    const part = document.createElement('span');
    part.className = 'stamp-part';
    part.textContent = text;
    if (index === 0) return [part];
    const dot = document.createElement('span');
    dot.className = 'stamp-dot';
    dot.textContent = ' · ';
    return [dot, part];
  });
  element.replaceChildren(...nodes);
}

// The card's address, written whole: one nowrap span per segment ("/?player=1641705", "&standouts=2025-26", "&type=po") and a <wbr> before each
// "&", so a narrow phone breaks it there and nowhere else.
export function fillStampPath(element, segments) {
  const nodes = segments.flatMap((segment, index) => {
    const span = document.createElement('span');
    span.textContent = segment;
    return index === 0 ? [span] : [document.createElement('wbr'), span];
  });
  element.replaceChildren(...nodes);
}
