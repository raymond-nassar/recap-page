// A small button that floats in the corner once the reader has scrolled a screen down, and takes
// them back to the top. Focus moves to the screen's heading before the button hides, so a keyboard
// or screen reader user lands where the page starts instead of on the document body.
export function createReturnToTop({
  el, win = window, label = 'Return to top', focusHeading = () => {}, threshold = () => win.innerHeight,
}) {
  const button = el('button', {
    type: 'button',
    class: 'return-to-top',
    'aria-label': label,
    title: label,
    hidden: true,
  }, [el('span', { 'aria-hidden': 'true', text: '\u2191' })]);

  let queued = false;
  const sync = () => {
    queued = false;
    button.hidden = !(win.scrollY > threshold());
  };
  // One check per frame: scroll fires many times a frame on a fling, and only the last position matters.
  win.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    win.requestAnimationFrame(sync);
  }, { passive: true });

  button.addEventListener('click', () => {
    const still = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    win.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    focusHeading();
    button.hidden = true;
  });
  return { button, sync };
}
