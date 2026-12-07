// The masthead's "Updated" line, shared by both pages. The date is the manifest's data date (the day the data was taken), printed in UTC,
// so every visitor (and every screenshot) shows the same day whatever time zone the browser is in. A manifest cached from before the
// data date existed (right after a publish) has only the export time, which is shown instead.
import { loadManifest } from './data.js?v=1fe1451b0f';

const UPDATE_LINE_FORMAT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// "Mon 23 Nov 2026". formatToParts lets us join the pieces ourselves: the locale's own format puts a comma after the weekday.
function formatUpdateDate(isoDate) {
  const part = Object.fromEntries(UPDATE_LINE_FORMAT.formatToParts(new Date(isoDate)).map(({ type, value }) => [type, value]));
  return `${part.weekday} ${part.day} ${part.month} ${part.year}`;
}

loadManifest()
  .then((manifest) => {
    document.getElementById('update-line').textContent = `Updated ${formatUpdateDate(manifest.data_date ?? manifest.exported_at)}`;
  })
  .catch(() => {});   // the page itself reports a missing manifest; the update line then simply stays empty
