// Wording of the table's Average row. The owner approves this copy; the stats page (the label's tooltip) and the glossary page both read it
// from here so the text exists once.

export const AVERAGE_ANCHOR = 'average-row';   // id of the Average text on the glossary page; the label's tooltip links to it
export const AVERAGE_LABEL = 'Average';
export const AVERAGE_SCREEN_READER_NAME = 'Average of the players shown';
export const AVERAGE_TIP = {
  text: 'Average of the players shown, with rates weighted by possessions.',
  href: `glossary.html#${AVERAGE_ANCHOR}`,
};

export const AVERAGE_GLOSSARY = {
  title: 'The Average row',
  paragraphs: [
    'The Average row shows the typical value among the players in the table, so you can tell at a glance whether a number is high or low. ' +
      'Rates and percentages are weighted by possessions: a player who was on the floor more counts more, which brings the row close to a league rate. ' +
      'Counts such as games and minutes are the plain average per player. ' +
      "It differs from a true league rate in two ways: players below the season’s minutes floor are never in the table, " +
      'and every filter you set (position, team, age, minutes, games) narrows it to the players left. ' +
      'It stays in place when you sort. ' +
      'While you search a name or compare players, it shows the average of the default view, so those players can be read against it. ' +
      'In Multi and Best X it averages the rows shown, each weighted by its possessions. ' +
      'Columns that cannot be averaged are left blank.',
  ],
};
