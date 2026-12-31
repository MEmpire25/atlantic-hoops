// Filter state and the filtering step: season file + filters -> indexes of the rows to show (source order).
// Ranks are computed over exactly this set.
import { normalizeForSearch } from './text.js?v=ed8fd9ae50';

// `columnFilters` (see column-filters.js) rides along so that Reset, which replaces this whole object, clears them too. filterRows below
// does not read them: main.js narrows its result by them, because a percentile filter needs the rank pool.
export function emptyFilters() {
  return { pos: '', team: '', minSeasons: 1, minMp: null, minGp: null, ageMin: null, ageMax: null, search: '', columnFilters: [] };   // minSeasons: Multi mode only
}

// Names of the filters that are currently narrowing the table. Drives the highlighted fields, the phone chips, the
// "Filters (n)" button and the deck.
export function activeFilterNames(filters) {
  const names = [];
  if (filters.pos) names.push('pos');
  if (filters.team) names.push('team');
  if (filters.minSeasons > 1) names.push('minSeasons');
  if (filters.minMp !== null) names.push('minMp');
  if (filters.minGp !== null) names.push('minGp');
  if (filters.ageMin !== null || filters.ageMax !== null) names.push('age');
  if (filters.search.trim()) names.push('search');
  return names;
}

// Text of the removable chip for an active filter (see activeFilterNames).
export function chipLabel(name, filters) {
  switch (name) {
    case 'pos': return `Pos: ${filters.pos}`;
    case 'team': return `Team: ${filters.team}`;
    case 'minSeasons': return `Min seasons: ${filters.minSeasons}+`;
    case 'minMp': return `MP ≥ ${filters.minMp}`;
    case 'minGp': return `GP ≥ ${filters.minGp}`;
    case 'search': return `“${filters.search.trim()}”`;
    default: return `Age ${ageRangeText(filters)}`;
  }
}

export function ageRangeText({ ageMin, ageMax }) {
  if (ageMin !== null && ageMax !== null) return `${ageMin}–${ageMax}`;
  return ageMin !== null ? `${ageMin} or older` : `${ageMax} or younger`;
}

export function filterRows(season, filters) {
  const { Pos, Team, MP, GP, Age, Seasons } = season.cols;   // Team and Age exist in single seasons only, Seasons in Multi only
  const typedSearch = filters.search.trim();
  const searchText = normalizeForSearch(typedSearch);
  // A box holding only punctuation ("." or "-") normalises to nothing, and every name contains nothing: it would show
  // everyone. Something was typed, so it must match no one, like any name that matches nobody.
  if (typedSearch && !searchText.trim()) return [];
  const ageFilterOn = filters.ageMin !== null || filters.ageMax !== null;
  const shown = [];

  for (let row = 0; row < season.n; row++) {
    if (filters.pos && Pos[row] !== filters.pos) continue;
    if (filters.team && Team[row] !== filters.team) continue;
    if (filters.minSeasons > 1 && Seasons[row] < filters.minSeasons) continue;
    if (filters.minMp !== null && !(MP[row] >= filters.minMp)) continue;
    if (filters.minGp !== null && !(GP[row] >= filters.minGp)) continue;
    if (ageFilterOn && !passesAgeRange(Age[row], filters)) continue;
    if (searchText && !season.searchNames[row].includes(searchText)) continue;
    shown.push(row);
  }
  return shown;
}

// A blank Age is excluded only when an age bound is set.
function passesAgeRange(age, filters) {
  if (age === null) return false;
  if (filters.ageMin !== null && age < filters.ageMin) return false;
  if (filters.ageMax !== null && age > filters.ageMax) return false;
  return true;
}
