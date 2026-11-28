// The masthead's "Updated" line, shared by both pages. The date comes from the manifest's export time and is printed in UTC,
// so every visitor (and every screenshot) shows the same day whatever time zone the browser is in.
import { loadManifest } from './data.js?v=c98423371a';

const UPDATE_LINE_FORMAT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// "Mon 23 Nov 2026". formatToParts lets us join the pieces ourselves: the locale's own format puts a comma after the weekday.
function formatUpdateDate(isoTimestamp) {
  const part = Object.fromEntries(UPDATE_LINE_FORMAT.formatToParts(new Date(isoTimestamp)).map(({ type, value }) => [type, value]));
  return `${part.weekday} ${part.day} ${part.month} ${part.year}`;
}

loadManifest()
  .then((manifest) => {
    document.getElementById('update-line').textContent = `Updated ${formatUpdateDate(manifest.exported_at)}`;
  })
  .catch(() => {});   // the page itself reports a missing manifest; the update line then simply stays empty
