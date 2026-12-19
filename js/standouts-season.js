// Which season the Standouts view shows, and the three Impact lines the chart draws. Pure functions over a player's regular-season or
// playoffs block (see the data contract) and the manifest.
import { IMPACT_LINES } from './standouts-copy.js?v=b381fad69f';

const IMPACT_KEY = IMPACT_LINES[0].key;

// The player's peak: the season with the highest Impact Aggregate among `seasonLabels`, a tie going to the later season. Only seasons the
// block has count. The block lists seasons newest first, so the first of equal values is the later season.
export function peakSeason(block, seasonLabels) {
  let peak = null;
  let peakValue = -Infinity;
  block.seasons.forEach((label, row) => {
    const value = block.cols[IMPACT_KEY][row];
    if (seasonLabels.includes(label) && value > peakValue) {
      peak = label;
      peakValue = value;
    }
  });
  return peak;
}

// The season the view opens on. `seasonsInView` are the seasons of the table the card was opened from (one season, the ticked seasons of
// Multi, the counted seasons of a Best X window): the player's peak among those he has. With none (a search or a plain link), the newest
// season of this type if he has it, otherwise his peak.
export function defaultSeason(block, type, manifest, seasonsInView) {
  const inView = seasonsInView ? peakSeason(block, seasonsInView) : null;
  if (inView) return inView;
  const newest = manifest.seasons[type][0];
  return block.seasons.includes(newest) ? newest : peakSeason(block, block.seasons);
}

// One entry per season from the player's first to his last of this type, oldest first: { season, live, values }, where `values` holds
// the three Impact Aggregates in IMPACT_LINES order, or is null for a season he has no row in (a gap).
export function impactSeasons(block, type, manifest) {
  const allSeasons = manifest.seasons[type];   // newest first
  const newest = allSeasons.indexOf(block.seasons[0]);
  const oldest = allSeasons.indexOf(block.seasons[block.seasons.length - 1]);
  return allSeasons.slice(newest, oldest + 1).reverse().map((season) => {
    const row = block.seasons.indexOf(season);
    return {
      season,
      live: season === manifest.in_progress[type],
      values: row < 0 ? null : IMPACT_LINES.map(({ key }) => block.cols[key][row]),
    };
  });
}

// The index (in `seasons`, from impactSeasons) the chart's flag shows at rest: the season in progress when the player has values in it,
// otherwise his peak. `isPeak` tells the flag to name it as the peak.
export function restingSeason(seasons, block) {
  const liveIndex = seasons.findIndex((entry) => entry.live);   // the season in progress is a player's newest, so he has values in it
  if (liveIndex >= 0) return { index: liveIndex, isPeak: false };
  const peak = peakSeason(block, block.seasons);
  return { index: seasons.findIndex((entry) => entry.season === peak), isPeak: true };
}
