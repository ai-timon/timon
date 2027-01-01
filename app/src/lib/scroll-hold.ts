/** What tells that the reader has taken the page over. */
const READER = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
/** Past it, what still grows is no longer the page opening. */
const HOLD_MS = 4000;
/** Room left above a part, clear of the fade of the scrolled body. */
const ABOVE = 20;

/**
 * Brings a part of a scrolled body into place and keeps it there while the page
 * fills in: the parts above it read their content from the daemon, and each
 * answer would push it down. Lets go at the reader's first gesture.
 *
 * `find` runs again each time, for a part that is not painted yet.
 */
export function holdInPlace(body: HTMLElement, find: () => HTMLElement | null, align: 'start' | 'center'): () => void {
  const place = () => {
    const part = find();
    if (!part) return;
    const top = part.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
    const above = align === 'start' ? ABOVE : Math.max(ABOVE, (body.clientHeight - part.offsetHeight) / 2);
    const wanted = Math.max(0, top - above);
    if (Math.abs(body.scrollTop - wanted) > 1) body.scrollTop = wanted;
  };
  place();
  if (typeof ResizeObserver === 'undefined') return () => undefined;
  const sizes = new ResizeObserver(place);
  for (const child of Array.from(body.children)) sizes.observe(child);
  const release = () => {
    sizes.disconnect();
    clearTimeout(timer);
    for (const name of READER) document.removeEventListener(name, release, true);
  };
  const timer = setTimeout(release, HOLD_MS);
  for (const name of READER) document.addEventListener(name, release, { capture: true, passive: true });
  return release;
}
