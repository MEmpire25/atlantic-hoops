// Loads the data files. Only the manifest, the glossary and the season being viewed are ever fetched (the player tile adds
// one player file, and one box file per column it draws; the player search adds the player index when first used), and each file is fetched once: later requests reuse the cached
// promise (player files are the one exception, see loadPlayer). URLs are relative so the site works from a sub-path
// (GitHub Pages project site).
//
// The host lets browsers reuse any file for 10 minutes without asking. Right after a publish that could pair a new manifest
// with an old cached season file (a column the manifest lists but the file lacks). So the manifest is always revalidated
// (a "304 Not Modified" costs almost nothing), and every other file is requested as `<path>?d=<stamp>` with the stamp taken
// from the manifest: a changed file gets a new URL, an unchanged one keeps its URL and stays cached.
import { normalizeForSearch } from './text.js?v=8ede3f750a';

const cache = new Map();

function fetchJson(url, options) {
  return fetch(url, options).then((response) => {
    if (response.ok) return response.json();
    throw Object.assign(new Error(`Could not load ${url} (${response.status})`), { status: response.status });
  });
}

function fetchJsonOnce(url, options) {
  if (!cache.has(url)) {
    const request = fetchJson(url, options);
    // A failed load must not stay cached, or "Retry" would keep returning the same failure.
    request.catch(() => cache.delete(url));
    cache.set(url, request);
  }
  return cache.get(url);
}

export function loadManifest() {
  return fetchJsonOnce('data/manifest.json', { cache: 'no-cache' });
}

// `path` with its stamp as query string. `pickStamp` reads the stamp from `manifest.data_stamps`. A manifest exported before
// the stamps existed has none, and the plain path is used.
async function stampedUrl(path, pickStamp) {
  const stamps = (await loadManifest()).data_stamps;
  return stamps ? `${path}?d=${pickStamp(stamps)}` : path;
}

export async function loadGlossary() {
  return fetchJsonOnce(await stampedUrl('data/glossary.json', (stamps) => stamps.glossary));
}

// A file can lack a column the manifest lists (a cached file from before the column was added). Every such column is added
// as all blanks, so the table, ranks, Multi and charts show dashes and no rank instead of failing on `undefined`.
// `columns` is a file's `cols`, `length` its number of rows (or seasons). In a player file's block, `rankLists` holds its
// `rank`, `pct` and `of` objects, and the ranked columns get blank lists there too.
function addMissingColumns(manifest, columns, length, rankLists = []) {
  for (const { key, format, rank } of manifest.columns) {
    if (key in columns) continue;
    columns[key] = new Array(length).fill(null);
    if (format !== 'text' && rank !== 'none') {
      for (const list of rankLists) list[key] = new Array(length).fill(null);
    }
  }
}

// The exact weights of the columns whose Multi rule weighs by a hidden count: column key -> the whole numbers, one per row.
// A season file carries the counts in `w`, outside `cols` so that no table, picker or chart can reach them; the manifest's
// `count_weights` says which key of `w` belongs to which rule. A file without `w` gives an empty map, and the Multi, Best X and
// Average row calculations then leave its values out of those averages (they have no exact weight to count).
function countWeightsOf(manifest, file) {
  const weights = new Map();
  for (const column of manifest.columns) {
    const counts = file.w?.[manifest.count_weights[column.multi]];
    if (counts) weights.set(column.key, counts);
  }
  return weights;
}

// A season file is {n, id, cols, w}. The searchable lower-case player names and the exact count weights are added once here
// so typing in the search box does not normalize 450 names on every keystroke.
export async function loadSeason(seasonType, seasonLabel) {
  const manifest = await loadManifest();
  const url = await stampedUrl(`data/${seasonType}/${seasonLabel}.json`, (stamps) => stamps.seasons[seasonType][seasonLabel]);
  const file = await fetchJsonOnce(url);
  if (!file.searchNames) {
    addMissingColumns(manifest, file.cols, file.n);
    file.searchNames = file.cols.Player.map(normalizeForSearch);
    file.countWeights = countWeightsOf(manifest, file);
  }
  return file;
}

// One player's file (every season, with precomputed ranks), or null when there is no such player: an unknown id in a link.
// Ids are plain numbers, so anything else is refused here instead of being put into a URL. Only the latest player stays in
// memory: a file is up to 200 KB of JSON (several times that as objects) and a visitor can open hundreds of players; the
// browser's own HTTP cache makes opening one again quick.
let latestPlayer = null;   // { entityId, request }

async function fetchPlayerFile(entityId) {
  const manifest = await loadManifest();
  const file = await fetchJson(await stampedUrl(`data/players/${entityId}.json`, (stamps) => stamps.players));
  for (const block of [file.rs, file.po]) {
    if (block) addMissingColumns(manifest, block.cols, block.seasons.length, [block.rank, block.pct, block.of]);
  }
  return file;
}

export async function loadPlayer(entityId) {
  if (!/^\d+$/.test(entityId)) return null;
  if (latestPlayer?.entityId !== entityId) latestPlayer = { entityId, request: fetchPlayerFile(entityId) };
  try {
    return await latestPlayer.request;
  } catch (error) {
    if (latestPlayer?.entityId === entityId) latestPlayer = null;   // a failed load is not kept, so opening the player again retries
    if (error.status === 404) return null;
    throw error;
  }
}

// Every player in one file, for the player search: { id, name, rs, po, rsSeasons } as parallel lists (see the data contract). It sits in
// the players folder, so it carries that folder's stamp. It is fetched only when the search is first used.
export async function loadPlayerIndex() {
  return fetchJsonOnce(await stampedUrl('data/players/index.json', (stamps) => stamps.players));
}

// The box-plot numbers of one column for every season of a season type. File names replace characters that file names and
// URLs cannot hold, see the data contract ("TS%" is "TS~25").
export async function loadBoxes(seasonType, columnKey) {
  const stem = columnKey.replace(/[^A-Za-z0-9_-]/g, (character) => `~${character.charCodeAt(0).toString(16).padStart(2, '0')}`);
  return fetchJsonOnce(await stampedUrl(`data/boxes/${seasonType}/${stem}.json`, (stamps) => stamps.boxes[seasonType]));
}

// Several season files at once (Multi mode), in the order asked for. One failed file fails the whole request.
export function loadSeasons(seasonType, seasonLabels) {
  return Promise.all(seasonLabels.map((label) => loadSeason(seasonType, label)));
}
