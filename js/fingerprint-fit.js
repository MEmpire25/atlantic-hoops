// Fits the Fingerprint's print to the back's body, which is measured, not set by breakpoints. On a computer the rows share the body's height
// (no scroll), each between ROW_MIN_PX and ROW_MAX_PX tall. Under COMPACT_BELOW_ROW_PX the compact set applies first (a shorter head row,
// smaller names, and the note moves into the "percentile" label's tooltip). Where the four columns do not fit across (phones, a tablet held
// upright) each tab becomes a block with its names under the strip, and the body scrolls.
//
// The result is two attributes and a size, which the stylesheet reads: data-fp-narrow on the body, data-fp-compact on the print's host,
// and --fp-row (the height of one tab's row) on the host.
const ROW_MIN_PX = 14;
const ROW_MAX_PX = 30;          // taller rows make the marks float apart, so the print stops reading as one picture
const COMPACT_BELOW_ROW_PX = 18;
const PROBE_SMALL_ROW_PX = 16;  // the print is measured at two row heights to learn how much it grows per pixel of row
const PROBE_LARGE_ROW_PX = 26;

export function fitPrint(printHost, body, isPhone) {
  printHost.style.removeProperty('--fp-row');
  delete printHost.dataset.fpCompact;
  delete body.dataset.fpNarrow;
  body.scrollTop = 0;
  if (isPhone || body.scrollWidth > body.clientWidth + 1) {
    body.dataset.fpNarrow = 'true';
    return;
  }

  const room = body.clientHeight - parseFloat(getComputedStyle(body).paddingBottom);
  const bodyTop = body.getBoundingClientRect().top;
  const printBottom = () => Math.max(...[...printHost.querySelectorAll('.fp, .fp-note')].map((element) => element.getBoundingClientRect().bottom));
  const usedAt = (rowPx) => {
    printHost.style.setProperty('--fp-row', `${rowPx}px`);
    return printBottom() - bodyTop;
  };
  const tallestRowThatFits = () => {
    const usedAtSmall = usedAt(PROBE_SMALL_ROW_PX);
    const growthPerPx = (usedAt(PROBE_LARGE_ROW_PX) - usedAtSmall) / (PROBE_LARGE_ROW_PX - PROBE_SMALL_ROW_PX);
    return PROBE_SMALL_ROW_PX + Math.floor((room - usedAtSmall) / growthPerPx * 10) / 10;
  };

  let row = tallestRowThatFits();
  if (row < COMPACT_BELOW_ROW_PX) {
    printHost.dataset.fpCompact = 'true';
    row = tallestRowThatFits();
  }
  printHost.style.setProperty('--fp-row', `${Math.max(ROW_MIN_PX, Math.min(ROW_MAX_PX, row))}px`);
}
