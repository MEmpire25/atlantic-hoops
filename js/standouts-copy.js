// The words of the Standouts view that are not column names or glossary text. Column names, tooltips and the credit tag come from the
// manifest and the glossary, so they are never written here.

export const VIEW_NAME = 'Standouts';
export const CHART_TITLE = 'Impact, season by season';
export const BEST_HEADING = 'Best';
export const WORST_HEADING = 'Worst';
export const SEASON_LABEL = 'Season';
export const NOTE = 'Percentile among players above the minutes floor that season.';
export const AVERAGE_PLAYER_LABEL = 'average player';
export const PEAK_WORD = 'Peak';
export const NO_QUALIFYING_MINUTES = '· no qualifying minutes';
export const NO_PICTURE_TITLE = 'No picture of this view yet';

// The three Impact Aggregates the chart and the figures show, in the order they are drawn and listed. `shortName` is the chart's line-end
// label, and the figures' head when the full column name does not fit.
export const IMPACT_LINES = [
  { key: 'Score', shortName: 'Impact' },
  { key: 'O-Score', shortName: 'O-Impact' },
  { key: 'D-Score', shortName: 'D-Impact' },
];

export const tabLinkTitle = (tabName, columnName) => `Open ${tabName}, sorted by ${columnName}`;
