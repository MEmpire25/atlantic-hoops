// The label of a column where no banner shows above it: Standouts, the Fingerprint back, the "Sorted by" lines, the chart title, the margin
// note, the glossary's lists, the column picker without headings, the empty-column notice and the screen-reader labels of headers.
//
// Names repeat on purpose in the ball-screen tabs (PPP of each role), so a bare name there would not say which column it is. A name that
// repeats within one of its tabs gets the short role of its banner in front ("Handler · PPP"); a name that is unique in every tab it
// belongs to stays as it is. The repeats are worked out from the manifest's tabs, not listed by hand.
//
// The label is written onto the manifest's column (`label`) rather than kept in a module of its own: the picture of the player card is drawn
// in a frame that runs its own copy of every module, and it receives the page's column objects.
import { indexRoleLabels } from './columns.js?v=e1869e96ca';

const ROLE_SEPARATOR = ' · ';

// Call once the manifest and the glossary are loaded, before any label is drawn. Only the columns that need a role get a `label`.
export function addRoleLabels(manifest, glossary) {
  const roleLabels = indexRoleLabels(glossary);
  const columnsByKey = new Map(manifest.columns.map((column) => [column.key, column]));

  for (const tab of manifest.tabs) {
    const keysByName = new Map();
    for (const { key } of tab.columns) {
      const name = columnsByKey.get(key).name;
      keysByName.set(name, [...(keysByName.get(name) ?? []), key]);
    }
    for (const keys of keysByName.values()) {
      if (keys.length < 2) continue;
      for (const key of keys) {
        const column = columnsByKey.get(key);
        if (roleLabels.has(key)) column.label = `${roleLabels.get(key)}${ROLE_SEPARATOR}${column.name}`;
      }
    }
  }
}

// `column` is a manifest entry (or any entry with a key and a name, such as the Seasons column).
export const columnLabel = (column) => column.label ?? column.name;
