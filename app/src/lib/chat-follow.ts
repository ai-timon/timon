/**
 * Whether the chat thread keeps following its end while it grows (an answer
 * being written, a turn arriving), decided from the reader's moves.
 *
 * It used to be a distance: within 160 px of the end, the thread counted as
 * followed. While an answer streams, the thread is pinned again after every
 * frame, so a move up smaller than that (a wheel notch, an arrow key, the
 * start of a swipe, a slow trackpad) still read as "at the end" and the next
 * frame pulled it back down: the reader could never leave. A move up of a
 * pixel or more now releases the thread, and only coming back to the end
 * follows again.
 *
 * The browser must not move a followed thread up by itself: its scroll
 * anchoring does when a bubble above changes height (`content-visibility` in
 * `globals.css`), and that move would read as the reader's. The chat turns
 * anchoring off while the thread follows (`chat-client.tsx`).
 */
import { isThreadEnd } from './header-scroll';

/** Coming back down this close to the end (about two lines) follows again. A
 *  reader scrolling down to catch up rarely lands exactly on an end that keeps
 *  moving away; a wider margin would snap a reader who nudges down a little
 *  while re-reading the last lines. */
export const FOLLOW_RESUME = 48;

/** A move up smaller than this is layout rounding, not the reader. The
 *  browser settles a written position on a device pixel, up to half of one
 *  away (0.56 px at 90 % zoom), while the smallest move the reader makes is a
 *  whole one: three quarters of a device pixel tells them apart, and never
 *  less than half a CSS pixel. */
function moveEpsilon(pixelRatio: number): number {
  return Math.max(0.5, 0.75 / (pixelRatio > 0 ? pixelRatio : 1));
}

/** What the thread's scroller measures, read off the element itself. */
export type ThreadBox = { scrollTop: number; scrollHeight: number; clientHeight: number };

/** Where the thread was at the previous reading: a scroll event, or the
 *  thread's own write (a pin to the end, a restored position). */
export type ThreadSeen = { top: number; height: number; client: number };

/** The position, held at the end: iOS lets a swipe carry it past the end for
 *  its rubber band, and the spring back is not a move up. */
function topOf(box: ThreadBox): number {
  return Math.min(box.scrollTop, Math.max(0, box.scrollHeight - box.clientHeight));
}

/** What to keep of a reading, to measure the next move from. */
export function threadSeen(box: ThreadBox): ThreadSeen {
  return { top: topOf(box), height: box.scrollHeight, client: box.clientHeight };
}

/**
 * `pixelRatio` is the page's `devicePixelRatio`: the desktop app's zoom
 * (80 %, 90 %) makes it fractional.
 */
export function followsThreadEnd(following: boolean, seen: ThreadSeen, box: ThreadBox, pixelRatio = 1): boolean {
  const end = Math.max(0, box.scrollHeight - box.clientHeight);
  const top = topOf(box);
  const fromEnd = end - top;
  // Measured from where the browser alone would have left the reader: where
  // they were, or the new end if the thread got shorter or its box taller
  // (it clamps the position). A clamp is not a decision, a move beyond it is.
  const moved = top - Math.min(seen.top, end);
  // Before the end: a pixel up from the end still reads as the end, and the
  // next frame's pin would undo it, so a slow trackpad could never leave.
  // Wheel, keys, swipe, scrollbar, a jump to a quoted message: the reader
  // went up.
  if (moved < -moveEpsilon(pixelRatio)) return false;
  // The end follows again only when something brought the reader there: the
  // thread getting shorter or the box taller, or a move down. Standing a pixel
  // from the end after a pixel up is still the reader's choice, and the next
  // pin would undo it.
  const endCame = box.scrollHeight < seen.height || box.clientHeight > seen.client;
  if (endCame && isThreadEnd(fromEnd)) return true;
  if (moved > 0 && fromEnd <= FOLLOW_RESUME) return true;
  return following;
}
