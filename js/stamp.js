// The stamp bar under the stats table and at the bottom of the player card: it says what the table on screen shows, so a screenshot of it
// always carries its own context. Pure text-building; main.js and player-tile.js keep the state. The words are the table's own (tab, season, season type, filters), never
// how a number is made.
import { ageRangeText } from './filters.js?v=98a90cf207';
import { seasonAndTypeText } from './caption.js?v=98a90cf207';

const UPDATED_FORMAT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });   // UTC, like the masthead: every visitor sees the same day

const updatedText = (dataDate) => `updated ${UPDATED_FORMAT.format(new Date(dataDate))}`;   // dataDate: "YYYY-MM-DD", the day the data was taken

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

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

// The right-hand text of the stamp bar, as plain text. `s`: tabName, seasonLabel (one season, Multi's span or "N seasons", or "Best 5 seasons"),
// typeName, multi (seasons are combined), windowSize (Best X only, else null), seasonCount, filters, floor (the data's minutes floor:
// the minimum when no Min MP filter is set; null when there is none to name), compare, comparedCount (null until the table is ready), dataDate.
export function stampText(s) {
  const parts = [s.tabName];
  if (s.windowSize) {
    parts.push(s.seasonLabel, s.typeName);   // "Impact · Best 5 seasons · Regular Season"
  } else if (s.multi) {
    parts.push(`Multi ${seasonAndTypeText(s.seasonLabel, s.typeName)}`);
    if (!s.seasonLabel.endsWith('seasons')) parts.push(plural(s.seasonCount, 'season'));   // a "3 seasons" label already says it
  } else {
    parts.push(seasonAndTypeText(s.seasonLabel, s.typeName));
  }
  if (s.compare) parts.push(s.comparedCount === null ? 'compare view' : `${plural(s.comparedCount, 'player')} compared`);
  parts.push(...filterParts(s.filters, s.multi));
  // In the compare view the data's own floor is not worth a mention: the players were picked, not filtered.
  if (s.filters.minMp !== null || (!s.compare && s.floor !== null)) parts.push(`min ${s.filters.minMp ?? s.floor} MP${s.multi ? ' in total' : ''}`);
  parts.push(updatedText(s.dataDate));
  return parts.join(' · ');
}

// The right-hand text of the player card's stamp bar: "LeBron James · Impact · Regular Season · updated 23 Nov 2026", with "percentiles"
// before the date while the numbers beside the values are percentiles. `s`: playerName, tabName, typeName, percentile (true or false), dataDate.
export function playerStampText(s) {
  const parts = [s.playerName, s.tabName, s.typeName];
  if (s.percentile) parts.push('percentiles');
  parts.push(updatedText(s.dataDate));
  return parts.join(' · ');
}

// The same for the card's Standouts view: "Nikola Jokić · Standouts · 2025-26 Regular Season · updated 16 Dec 2026". `s`: playerName,
// viewName, seasonLabel, typeName, dataDate.
export function standoutsStampText(s) {
  return [s.playerName, s.viewName, seasonAndTypeText(s.seasonLabel, s.typeName), updatedText(s.dataDate)].join(' · ');
}
