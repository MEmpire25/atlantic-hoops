// The keyboard shortcuts list: a small dialog that is not linked from anywhere; visitors find it by pressing "?". It lists whatever
// shortcuts.js hands it, so the list can never say something the keys do not do.
import { escapeHtml } from './text.js?v=f8d61f84e1';

const $ = (id) => document.getElementById(id);

// `phone` is the phone breakpoint's MediaQueryList: the list is not offered there (it also cannot be drawn there, see site.css).
export function setUpShortcutsOverlay(phone) {
  const scrim = $('keys-scrim');
  const dialog = $('keys');
  const closeButton = $('keys-close');
  let focusBeforeOpening = null;
  const isOpen = () => !scrim.hidden;

  function fill(shortcuts) {
    const contextCell = (context) => (context
      ? escapeHtml(context.text)
      : '<span aria-hidden="true">&ndash;</span><span class="sr-only">does nothing</span>');
    $('keys-table').innerHTML = '<thead><tr><th scope="col">Key</th><th scope="col">Stats table</th><th scope="col">Player card open</th></tr></thead><tbody>' +
      shortcuts.map((shortcut) => `<tr><th scope="row"><kbd>${escapeHtml(shortcut.label)}</kbd></th><td>${contextCell(shortcut.table)}</td><td>${contextCell(shortcut.card)}</td></tr>`).join('') +
      '</tbody>';
  }

  function open() {
    if (phone.matches || isOpen()) return;
    focusBeforeOpening = document.activeElement;
    scrim.hidden = false;
    scrim.inert = false;   // the player card makes every other part of the page inert while it is open; the list may open over the card
    closeButton.focus();
  }

  function close() {
    scrim.hidden = true;
    if (focusBeforeOpening?.isConnected) focusBeforeOpening.focus({ preventScroll: true });
    focusBeforeOpening = null;
  }

  const closeIfOpen = () => { if (isOpen()) close(); };

  // While the list is open it is the only thing that takes keys. This runs in the capture phase on the window, ahead of the player card's own
  // Esc handler, so Esc closes the list and leaves the card open. The Close button is the one control inside, so Tab stays on it.
  window.addEventListener('keydown', (event) => {
    if (!isOpen() || event.ctrlKey || event.altKey || event.metaKey) return;
    event.stopImmediatePropagation();
    if (event.key === 'Tab') event.preventDefault();
    if (event.key !== 'Escape' && event.key !== '?') return;
    event.preventDefault();
    if (!event.repeat) close();
  }, true);

  scrim.addEventListener('click', (event) => { if (event.target === scrim) close(); });
  closeButton.addEventListener('click', close);
  // A click on the dialog's own text moves focus to the dialog itself (tabindex -1), which counts as inside.
  document.addEventListener('focusin', (event) => { if (isOpen() && !dialog.contains(event.target)) closeButton.focus(); });
  // Going back or forward in the history can open or close the player card under the list, and a window resized to a phone cannot show it.
  window.addEventListener('popstate', closeIfOpen);
  phone.addEventListener('change', closeIfOpen);

  return { fill, open };
}
