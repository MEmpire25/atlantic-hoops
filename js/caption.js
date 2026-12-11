// The caption above the table: a heading (tab, season, season type) and a one-line deck that says what the table shows.
// Pure text-building; main.js keeps the state and decides which phase the page is in. The deck states only what the table
// shows (counts, filters, season, sort column), never how a number is made.
import { activeFilterNames, ageRangeText } from './filters.js?v=f960041315';
import { escapeHtml } from './text.js?v=f960041315';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// The season and the season type as one phrase: "2026-27 Regular Season". A count of seasons ("2 seasons", "Best 5 seasons") is not a
// season name, so the type follows after a comma: "2 seasons, Regular Season". The heading and the phone deck's lead share it.
export function seasonAndTypeText(seasonText, typeName) {
  const joiner = /\d+ seasons$/.test(seasonText) ? ', ' : ' ';
  return `${seasonText}${joiner}${typeName}`;
}

// "Impact" with the season and type after it in a lighter, smaller italic: "Impact, 2026-27 Regular Season".
export function captionTitleHtml(tabName, seasonText, typeName) {
  return `${escapeHtml(tabName)}<i>, ${escapeHtml(seasonAndTypeText(seasonText, typeName))}</i>`;
}

// Best X: "Impact" with "Best 5 seasons · Regular Season" after it in the same lighter italic.
export function bestXCaptionTitleHtml(tabName, windowSize, typeName) {
  return `${escapeHtml(tabName)} <i>Best ${windowSize} seasons · ${escapeHtml(typeName)}</i>`;
}

// The active filters in the deck's words, in a fixed order. A name search is not listed: the deck's headline carries it.
function filterPhrases(filters, multi) {
  const names = activeFilterNames(filters);
  const total = multi ? ' in total' : '';
  const phrases = [];
  if (names.includes('pos')) phrases.push(`position ${filters.pos}`);
  if (names.includes('team')) phrases.push(`team ${filters.team}`);
  if (names.includes('age')) phrases.push(`age ${ageRangeText(filters)}`);
  if (names.includes('minSeasons')) phrases.push(`at least ${plural(filters.minSeasons, 'season')}`);
  if (names.includes('minMp')) phrases.push(`at least ${filters.minMp} minutes${total}`);
  if (names.includes('minGp')) phrases.push(`at least ${filters.minGp} games${total}`);
  return phrases;
}

// The deck while the table shows players. `d`: shown (rows on screen), poolSize (players the ranks are over when a name is
// searched), floor (the data's minutes floor), filters, multi (seasons are combined), windowSize (Best X only, else null),
// seasonCount, compare, sortName (null when no table is shown).
function playersDeck(d) {
  const search = d.filters.search.trim();
  const phrases = filterPhrases(d.filters, d.multi);
  const players = plural(d.shown, 'player');
  let headline = d.windowSize ? players : `${players} with at least ${d.floor} minutes${d.multi ? ' in total' : ''}`;
  if (d.compare) headline = `Comparing ${players}`;
  else if (search) headline = `${players} ${d.shown === 1 ? 'matches' : 'match'} “${search}”`;
  else if (phrases.length) headline = players;

  const parts = [headline];
  if (phrases.length) parts.push(phrases.join(', '));
  if (d.multi && !d.windowSize) parts.push(plural(d.seasonCount, 'season'));
  if (search) parts.push(`ranks are among all ${d.poolSize} players`);
  return parts;
}

// `d.phase`: 'loading', 'error', 'empty-tab' or 'players'. `d.lead` is the season and type, shown before the deck on phones only
// (there is no heading there). On phones the "sorted by" part is dropped as well. `d.season` is the single season's label.
export function deckHtml(d) {
  const lead = `<span class="deck-lead">${escapeHtml(d.lead)} &middot; </span>`;
  if (d.phase === 'loading') return `${lead}Loading ${d.multi ? plural(d.seasonCount, 'season') : escapeHtml(d.season)}…`;
  if (d.phase === 'error') return `${lead}Could not load ${d.multi ? 'the selected seasons' : 'this season'}`;
  if (d.phase === 'empty-tab') return `${lead}No data for this tab in ${d.multi ? 'these seasons' : 'this season'}`;
  const sorted = d.sortName ? `<span class="deck-sort"> &middot; sorted by ${escapeHtml(d.sortName)}</span>` : '';
  return lead + escapeHtml(playersDeck(d).join(' · ')) + sorted;
}
