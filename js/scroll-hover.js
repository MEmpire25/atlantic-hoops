// Marks a scroll box with `has-pointer` while the pointer is over it; CSS draws the box's scroll bar only then.
// This is a class and not :hover because Chromium repaints a custom scroll bar when a class on the box changes, but not when the
// box's :hover changes (the bar would stay as it was until something else invalidated it).
export function markWhilePointerOver(box) {
  box.addEventListener('pointerenter', () => box.classList.add('has-pointer'));
  box.addEventListener('pointerleave', () => box.classList.remove('has-pointer'));
}
