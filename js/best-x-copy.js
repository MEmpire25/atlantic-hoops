// Wording that belongs to the Best X seasons mode. The owner approved this copy; the stats page and the glossary page both read it from
// here so the text exists once. It names Impact Aggregate and possession weighting and nothing more about how the numbers are made.
import { escapeHtml } from './text.js?v=f960041315';
import { SEASONS_KEY } from './multi-copy.js?v=f960041315';

export const BEST_X_ANCHOR = 'best-x-seasons';   // id of the Best X text on the glossary page; the switch and Seasons tooltips link to it
const GLOSSARY_LINK = `glossary.html#${BEST_X_ANCHOR}`;
const GLOSSARY_LINK_TEXT = 'Glossary: Best X seasons';

// The Best X switch: its tooltip (X is the word here: the switch does not know the number) and the link under it.
export const SWITCH_TIP = { text: 'Best X: each player’s best stretch of X seasons, judged by Impact Aggregate.', href: GLOSSARY_LINK, linkText: GLOSSARY_LINK_TEXT };

// The X picker: the group's name and its two buttons, as a screen reader says them.
export const PICKER_LABEL = 'Seasons per player, 3 to 10';
export const FEWER_BUTTON_LABEL = 'Fewer seasons';
export const MORE_BUTTON_LABEL = 'More seasons';

// The note line under the controls.
export const bestXNoteHtml = (x) => `<b>Best ${x}:</b> one row per player, from their best stretch of ${x} qualifying seasons by Impact Aggregate. ` +
  `Averages are weighted by possessions; GP, MP and possessions are totals. Players with fewer than ${x} qualifying seasons are left out.`;

// Shown once when Best X is switched on while a Team or Age filter was set.
export const FLASH_TEXT = 'Team and Age filters were cleared for Best X.';

// The empty state. `typeName` is "Regular Season" or "Playoffs".
export const emptyStateHtml = (x, typeName) => '<div class="panel-msg"><h2>No players left</h2>' +
  `<p>No player has ${x} qualifying ${escapeHtml(typeName)} seasons that also match these filters. Try fewer seasons or clear a filter.</p>` +
  '<button type="button" class="btn" data-reset>Reset filters</button></div>';

// The note at the foot of the column picker in Best X, worded like Multi's.
export const BEST_X_PICKER_NOTE_HTML = '<p class="pk-note">Columns that cannot be averaged are not listed in Best X.</p>';

// A season label as its end year: "2019-20" -> "'20". The Seasons cell label and the tooltip's skipped seasons both use it.
export const endYear = (label) => `’${label.slice(-2)}`;

// The tooltip of a Seasons cell. `labels` are the window's seasons and `skipped` the ones it leaves out, both oldest first.
// Skipped seasons are named by end year ("skipping ’18 and ’20") to keep the sentence short.
const listFormat = new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' });
export function seasonsCellTip(labels, skipped) {
  const first = labels[0];
  const last = labels[labels.length - 1];
  const text = skipped.length
    ? `${labels.length} seasons from ${first} to ${last}, skipping ${listFormat.format(skipped.map(endYear))} (too few minutes, or not played).`
    : `${labels.length} seasons in a row, ${first} to ${last}.`;
  return { title: 'Seasons', text, href: GLOSSARY_LINK, linkText: GLOSSARY_LINK_TEXT };
}

// The player card opened from a Best X row names the window. `seasonLabels` are the window's seasons, oldest first; the years are the end
// years of the first and last ("’16–’22"), like the Seasons cell.
const windowYears = (seasonLabels) => `${endYear(seasonLabels[0])}–${endYear(seasonLabels[seasonLabels.length - 1])}`;
export const windowKickerHtml = (x, seasonLabels) => `<span class="kicker-window">Best ${x} seasons</span> · ${windowYears(seasonLabels)}`;
// The chart's bracket label (capitals written out: the chart's text has no case rule). A phone's bracket is short, so it can use the label
// without the years when the full one does not fit.
export const windowBracketLabels = (x, seasonLabels) => ({ full: `BEST ${x} · ${windowYears(seasonLabels)}`, short: `BEST ${x}` });

// The Seasons column in Best X: its label is the window's end years ('16–'22), so it is text, and it replaces Multi's count.
export const BEST_X_SEASONS_COLUMN = { key: SEASONS_KEY, name: 'Seasons', format: 'text', rank: 'none', source: '', signed: false, multi: 'special' };
export const BEST_X_SEASONS_ENTRY = { tooltip: SWITCH_TIP.text, link: GLOSSARY_LINK };

export const BEST_X_GLOSSARY = {
  title: 'Best X seasons',
  paragraphs: [
    'A player’s peak, in one row. Choose X (3 to 10) and each player is shown over the best stretch of X qualifying seasons in their career, ' +
      'as judged by Impact Aggregate. Seasons are weighted by possessions, so a full season counts for more than a short one. ' +
      'Missed or too-short seasons are skipped, up to two in a row in the Regular Season and without limit in the Playoffs. ' +
      'Seasons before 2000-01 are not counted, and players with fewer than X qualifying seasons do not appear.',
  ],
};
