// The player's photo in the tile header, loaded straight from the NBA's image server (nothing is stored in this repository).
//
// TO TURN THE PHOTOS OFF, change the next line to `false`, then run the normal update. With it off the tile makes no
// request to the NBA, the header has no photo slot, and the name starts at the left edge.
export const SHOW_HEADSHOTS = true;

// The photo's address is this plus the player's EntityId (which is also the NBA's person id) plus ".png".
export const HEADSHOT_URL_BASE = 'https://cdn.nba.com/headshots/nba/latest/260x190/';

const PHOTO_WIDTH = 260;
const PHOTO_HEIGHT = 190;
const TILE_CLASS = 'with-headshot';   // on the tile while a photo slot is in its header; player-tile.css styles the header from it

// The slot has a fixed size from the start (CSS), so the header does not move while the photo loads. A photo that cannot be
// loaded leaves the slot in place with a neutral figure instead (CSS .is-fail), never a broken-image icon.
function buildSlot(entityId) {
  const slot = document.createElement('div');
  slot.className = 'headshot';
  slot.dataset.player = entityId;

  const image = new Image();
  image.alt = '';   // decorative: the player's name is right beside it
  image.width = PHOTO_WIDTH;
  image.height = PHOTO_HEIGHT;
  image.loading = 'lazy';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';   // the NBA is not told which page the visitor is on
  // The listeners come before the address, so an instant (cached) result cannot be missed.
  image.addEventListener('load', () => slot.classList.add('is-loaded'));
  image.addEventListener('error', () => slot.classList.add('is-fail'));
  image.src = `${HEADSHOT_URL_BASE}${encodeURIComponent(entityId)}.png`;
  slot.append(image);
  return slot;
}

// Puts the photo of `entityId` first in the tile's header. The same player keeps the photo already there (a tab or column
// choice must not load it again); another player gets a new slot.
export function showHeadshot(tile, entityId) {
  if (!SHOW_HEADSHOTS) return;
  const header = tile.querySelector('.tile-head');
  const current = header.querySelector('.headshot');
  if (current?.dataset.player === entityId) return;
  current?.remove();
  header.prepend(buildSlot(entityId));
  tile.classList.add(TILE_CLASS);
}

export function removeHeadshot(tile) {
  tile.querySelector('.headshot')?.remove();
  tile.classList.remove(TILE_CLASS);
}
