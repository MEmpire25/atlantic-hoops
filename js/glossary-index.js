// The glossary's section index: a sticky list on wide screens and a "Jump to" picker on phones. Both mark the section in view
// (as the page scrolls) and take the reader to a section when used. Returns the function that keeps a section marked when the
// page itself scrolled to it (a link with the section's address).
import { escapeHtml } from './text.js?v=9db59f7c30';

const READING_LINE = 0.3;      // a section counts as "in view" once its top has passed this fraction of the window's height
const SAME_SPOT = 2;           // px: scrolling less than this from where a jump landed does not cancel the jump

export function setUpSectionIndex(sections) {
  const nav = document.getElementById('section-nav');
  const jumpSelect = document.getElementById('jump-select');
  nav.innerHTML = sections.map(({ id, title }) => `<li><a href="#${id}">${escapeHtml(title)}</a></li>`).join('');
  jumpSelect.innerHTML = sections.map(({ id, title }) => `<option value="${id}">${escapeHtml(title)}</option>`).join('');
  const links = [...nav.querySelectorAll('a')];

  // A jump puts the section at the top of the window, which the last short sections cannot reach (the page ends first), so
  // the scroll position alone would name a later section. The chosen section therefore stays current until the reader
  // scrolls away from where the jump landed.
  let lastJump = null;   // { id, scrollY }

  // The line a section's top must pass to count as "in view". Far from the page end it sits at READING_LINE of the window's
  // height. Over the last stretch it slides down to the window's bottom edge, which it reaches exactly at the page end: the
  // last sections can never reach the reading line otherwise, so scrolling to the end names each of them in turn.
  function readingLine() {
    const windowHeight = window.innerHeight;
    const distanceToPageEnd = document.documentElement.scrollHeight - windowHeight - window.scrollY;
    return windowHeight - Math.min(distanceToPageEnd, windowHeight * (1 - READING_LINE));
  }

  function sectionInView() {
    if (lastJump && Math.abs(window.scrollY - lastJump.scrollY) <= SAME_SPOT) return lastJump.id;
    lastJump = null;
    const line = readingLine();
    const passed = sections.filter(({ id }) => document.getElementById(id).getBoundingClientRect().top <= line);
    return (passed.length ? passed[passed.length - 1] : sections[0]).id;
  }

  function markCurrentSection() {
    const currentId = sectionInView();
    links.forEach((link) => {
      if (link.hash === `#${currentId}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    jumpSelect.value = currentId;
  }

  // Called once the page has been scrolled to an element: when that element is a section, it stays current (see lastJump).
  function holdSectionAfterLanding(id) {
    if (!sections.some((section) => section.id === id)) return;
    lastJump = { id, scrollY: window.scrollY };
    markCurrentSection();
  }

  function jumpToSection(id) {
    document.getElementById(id).scrollIntoView();
    history.replaceState(null, '', `#${id}`);   // so a reload or a copied link comes back here
    holdSectionAfterLanding(id);
  }

  nav.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    jumpToSection(link.hash.slice(1));
  });
  jumpSelect.addEventListener('change', () => jumpToSection(jumpSelect.value));
  window.addEventListener('scroll', markCurrentSection, { passive: true });
  markCurrentSection();
  return holdSectionAfterLanding;
}
