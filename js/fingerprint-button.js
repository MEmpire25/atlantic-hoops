// The two buttons that turn the player card over: "Fingerprint" under the Standouts chart, and "Front" on the back. Both are plain
// buttons with a drawn icon and a word (an icon alone would read as a fingerprint login); player-tile.js handles their click through
// the data-turn-card attribute. Kept apart from the back's markup so the Standouts view can use the first without importing the back.
import { VIEW_NAME, TURN_BUTTON_TITLE, FRONT_BUTTON, FRONT_BUTTON_TITLE } from './fingerprint-copy.js?v=f8d61f84e1';

// Lines drawn as open loops, one of them broken, on a 16-unit grid.
const FINGERPRINT_ICON = '<svg class="fp-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.3 6.6C3.1 3.9 5.3 2.2 8 2.2c2.8 0 5 1.8 5.8 4.3"/>' +
  '<path d="M2.2 9.6c-.1-.4-.1-.9 0-1.3"/><path d="M13.9 8.4c.1 1.9-.3 3.6-1 5"/><path d="M4.1 12.6C3.7 11.5 3.6 10.3 3.7 9 4 6.5 5.8 4.6 8 4.6s4 1.8 4.2 4.2c.1.8 0 1.6-.1 2.3"/>' +
  '<path d="M6.2 14.3c-.7-1.4-1-3-1-4.6 0-1.8 1.2-3 2.8-3s2.8 1.3 2.8 3c0 2-.4 3.6-1.1 4.9"/><path d="M8 9.1c.1 1.9-.1 3.7-.7 5.4"/></svg>';

// An arrow turning back on itself.
const TURN_BACK_ICON = '<svg class="fp-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3.2 6.2A5.2 5.2 0 1 1 3 9.6"/><path d="M2.6 2.8v3.6h3.6"/></svg>';

export const turnButtonHtml = () =>
  `<button type="button" class="fp-turn" id="so-turn" data-turn-card title="${TURN_BUTTON_TITLE}">${FINGERPRINT_ICON}<span>${VIEW_NAME}</span></button>`;

export const frontButtonHtml = () =>
  `<button type="button" class="fp-turn fpb-front" id="fpb-front" data-turn-card title="${FRONT_BUTTON_TITLE}">${TURN_BACK_ICON}<span>${FRONT_BUTTON}</span></button>`;
