// The words of the Fingerprint (the back of the player card) that are not column names. Column names come from the manifest, so they are never
// written here. The camera's title is shared with the Standouts view (standouts-copy.js).
import { NOTE } from './standouts-copy.js?v=e1869e96ca';

export const VIEW_NAME = 'Fingerprint';
export const TURN_BUTTON_TITLE = 'Turn the card over: every stat this season';
export const FRONT_BUTTON = 'Front';
export const FRONT_BUTTON_TITLE = 'Turn the card back over';
export const DECK = 'Every ranked stat this season, at its percentile.';
export const TAB_COLUMN_HEADING = 'By tab';
export const WORST_HEADING = 'Worst';
export const BEST_HEADING = 'Best';
export const PERCENTILE_LABEL = 'percentile';

// The note under the print, with the player's own count of marks.
export const noteText = (markCount) => `${NOTE} Each mark is one ranked stat (${markCount} this season).`;

// What a screen reader says for one tab's strip.
export const stripLabel = (tabName, markCount) => `${tabName}: ${markCount} ${markCount === 1 ? 'stat' : 'stats'} by percentile`;

export const tabLabelTitle = (tabName) => `Open ${tabName}`;
