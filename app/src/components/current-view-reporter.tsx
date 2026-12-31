'use client';

/**
 * Tells the daemon which page this tab shows, so that an agent its person talks
 * to can read and arrange it without being told where they are. Among several
 * tabs, the daemon keeps the one focused last.
 */
import { useCallback, useEffect, useRef } from 'react';
import { useWorkspaceLayout } from '@/components/workspace-layout-provider';

export const CURRENT_VIEW_ENDPOINT = '/api/ui/current-view';
/** Under the daemon's five minutes, even in a hidden tab whose timers are slowed. */
const BEAT_MS = 60_000;
/** What the daemon takes as a view; another page is reported as one without a name. */
const VIEW = /^\/[a-z0-9/_-]{0,63}$/;

function put(body: unknown, keepalive = false): void {
  void fetch(CURRENT_VIEW_ENDPOINT, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive })
    // An older daemon, or one that is restarting: the next beat says it again.
    .catch(() => {});
}

export function CurrentViewReporter(): null {
  const { key, owner, view, project } = useWorkspaceLayout();
  // Not `crypto.randomUUID`: it is absent on a page served over plain HTTP.
  const tab = useRef('');
  const page = useRef<{ view: string | null; project: string | null } | null>(null);
  const focused = useRef<number | null>(null);

  const send = useCallback(() => {
    // A page of Timon embedded in another one is not where the person is.
    if (!page.current || window.self !== window.top) return;
    tab.current ||= `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    put({ tab: tab.current, ...page.current, focusedAgoMs: focused.current === null ? null : Math.max(0, Math.round(Date.now() - focused.current)) });
  }, []);

  const look = useCallback(() => {
    if (document.visibilityState === 'visible' && document.hasFocus()) focused.current = Date.now();
    send();
  }, [send]);

  useEffect(() => {
    // Signed out: nobody to report for. `key` null otherwise: the project of the
    // new page is still being resolved, and the last report stands until then.
    if (!owner || view === '/login') { page.current = null; return; }
    if (!key) return;
    page.current = { view: VIEW.test(view) ? view : null, project };
    look();
  }, [key, owner, view, project, look]);

  useEffect(() => {
    const leave = () => { if (page.current && tab.current) put({ tab: tab.current, gone: true }, true); };
    const timer = setInterval(send, BEAT_MS);
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    window.addEventListener('pageshow', look);
    window.addEventListener('pagehide', leave);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', look);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('pageshow', look);
      window.removeEventListener('pagehide', leave);
    };
  }, [send, look]);

  return null;
}
