// Marks an element with `className` while the scroll box `scroller` has content hidden past its right edge; CSS turns the class into a
// fade there. Scrolling, a resize of the box and a resize of anything in `watched` (the content that can grow or shrink) all change
// what is hidden, so each of them re-checks.
export function markWhileHiddenOnRight(scroller, marked, className, watched) {
  const check = () => {
    const hiddenOnRight = scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft > 1;   // 1px: scroll positions are fractional
    marked.classList.toggle(className, hiddenOnRight);
  };
  scroller.addEventListener('scroll', check, { passive: true });
  const resizeWatcher = new ResizeObserver(check);
  resizeWatcher.observe(scroller);
  watched.forEach((element) => resizeWatcher.observe(element));
}
