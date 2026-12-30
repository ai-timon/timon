'use client';

/**
 * A call lives in the document: whatever loads another one hangs it up. The
 * lease's answer to `beforeunload` is only a last resort — the browser asks
 * about "unsaved changes" and the desktop app does so in a box that blocks the
 * window, so the page that was asked for never shows until the call is cut.
 * While a call is on, a page is therefore opened in place wherever it can be.
 */

import { followAppLinks, isAppPage } from '@/lib/chat-navigation';
import { requestNavigation } from '@/lib/navigate-proposals';
import { callIsLive } from './lease';

/** The part of the Navigation API's `NavigateEvent` read here. */
type Navigating = Event & {
  navigationType: 'push' | 'replace' | 'reload' | 'traverse';
  destination: { url: string; sameDocument: boolean };
  hashChange: boolean;
  downloadRequest: string | null;
  formData: FormData | null;
};

/**
 * Next asks for the full load of an address once, then waits for the page to
 * leave. It was refused: the router is told the way a page back from the cache
 * is, or that address would never open again, even once the call is over.
 */
export function forgetHeldLoad(): void {
  window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
}

/**
 * Keeps the document while the returned function has not been called:
 *
 * - a plain link to a page of Timon, wherever it is drawn (a plugin page has
 *   no `next/link` to count on), goes through the app's router;
 * - any full load of one of those pages still attempted (the router itself
 *   falls back to it, notably once the app was updated under the window) is
 *   stopped before the browser asks anything, and handed to `reload`.
 *
 * The second part needs the Navigation API; without it the lease still asks.
 */
export function keepCallInPage(reload: (href: string) => void): () => void {
  const unfollow = followAppLinks(() => document.body, { push: requestNavigation });
  const navigation = (window as unknown as { navigation?: EventTarget }).navigation;
  const hold = (event: Event) => {
    const { cancelable, navigationType, destination, hashChange, downloadRequest, formData } = event as Navigating;
    // `pushState` and fragments stay in the document; a reload or a step back is the person's own.
    // The call may have ended since the last render: nothing is held for it any more.
    if (!callIsLive() || !cancelable || destination.sameDocument || hashChange || downloadRequest !== null || formData) return;
    if (navigationType !== 'push' && navigationType !== 'replace') return;
    const to = new URL(destination.url);
    if (!isAppPage(to)) return;
    event.preventDefault();
    reload(to.href);
  };
  navigation?.addEventListener('navigate', hold);
  return () => {
    unfollow();
    navigation?.removeEventListener('navigate', hold);
  };
}
