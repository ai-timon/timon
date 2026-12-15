'use client';

/**
 * Client half of `@timon/live`: "Talk to Timon" at the foot of the
 * navigation, a keyboard shortcut, and the call card.
 *
 * The session lives here, created once by `apply` and kept outside React:
 * the navigation and its button are painted again on every page, the call is
 * not. The card goes through the app's single toaster, painted above every
 * page (`/chat`, `/agents` and `/multichat` render without the `overlay`
 * slot), so it stays on screen while the person moves around. Unloading the
 * half (module switched off, account or capabilities changed) abandons the
 * call: nothing of it reaches the next context.
 */
import { useSyncExternalStore, type ReactElement } from 'react';
import { AudioLines } from 'lucide-react';
import { toast } from 'sonner';

import { useNavChrome } from '@/components/nav-link';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { simulatedEngine, type DemoScript } from '@/lib/live/engine';
import { createLiveSession, type LiveAnnouncement, type LiveFetch, type LiveSession } from '@/lib/live/session';
import { LiveCallCard } from './live/call-card';
import type { BundledClientPlugin } from './types';

const CARD_TOAST_ID = 'timon-live-card';
const DEVICE_KEY = 'timon.live.device';

/** The demonstration's project and agents, as the demo profile names them. */
const DEMO = { project: 'atlas', testsAgent: 'lea', docsAgent: 'paul', report: 'reports/latest.json', guide: 'guide.md' };

const liveFetch: LiveFetch = async (path, init) => {
  try {
    const res = await fetch(`/api/ui/live${path}`, {
      method: init?.method ?? 'GET',
      cache: 'no-store',
      ...(init?.body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) }),
    });
    const body = res.status === 204 ? {} : ((await res.json().catch(() => ({}))) as Record<string, unknown>);
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: {} };
  }
};

/** One id per browser profile: a second window of it is the same device,
 *  so opening a call there ends the call here. */
function deviceId(): string {
  try {
    const known = localStorage.getItem(DEVICE_KEY);
    if (known && /^[A-Za-z0-9_-]{1,80}$/.test(known)) return known;
    const id = `dev_${crypto.randomUUID().replace(/-/g, '')}`;
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return 'dev_unstored';
  }
}

function demoScript(): DemoScript {
  return {
    ...DEMO,
    request: t('live.demo.request'),
    followUp: t('live.demo.followUp'),
    ambiguousStop: t('live.demo.ambiguousStop'),
    replies: { followUp: t('live.demo.replyFollowUp'), ambiguousStop: t('live.demo.replyAmbiguousStop'), unknown: t('live.demo.replyUnknown') },
  };
}

const project = (slug: string) => slug.charAt(0).toUpperCase() + slug.slice(1); // shortcut: the slug stands for the project's name; read the name from the server once projects are listed in the card

/** One sentence about a finished job, from the facts the server handed over. */
function phrase(a: LiveAnnouncement): string {
  const failures = Array.isArray(a.summary.failures) ? (a.summary.failures as Array<{ title?: unknown }>) : [];
  const title = typeof failures[0]?.title === 'string' ? failures[0].title : '';
  if (typeof a.summary.total === 'number' && typeof a.summary.failed === 'number' && title) {
    return t('live.say.testFailure', { project: project(a.project), failed: a.summary.failed, total: a.summary.total, title });
  }
  return t('live.say.failure', { project: project(a.project), agent: a.agent });
}

let session: LiveSession | null = null;

function getSession(): LiveSession {
  session ??= createLiveSession({
    fetch: liveFetch,
    engine: () => simulatedEngine(demoScript(), { setTimeout: (fn, ms) => window.setTimeout(fn, ms), clearTimeout: (h) => window.clearTimeout(h as number) }),
    deviceId,
    phrase,
    notice: (key, vars) => t(`live.notice.${key}`, vars),
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (h) => window.clearInterval(h as number),
  });
  return session;
}

/** The demonstration's sentences, "said" by the person: the follow-up is
 *  spoken for a few seconds first, so results can arrive while they talk. */
function playDemo(step: 'request' | 'followUp' | 'ambiguousStop'): void {
  const s = getSession();
  const text = t(`live.demo.${step}`);
  if (step !== 'followUp') { s.hear(text); return; }
  const words = text.split(' ');
  let shown = 0;
  const timer = window.setInterval(() => {
    shown += 1;
    if (shown >= words.length || s.snapshot().phase !== 'live') {
      window.clearInterval(timer);
      s.setUserSpeaking(false);
      s.hear(text);
      return;
    }
    s.setUserSpeaking(true, words.slice(0, shown).join(' '));
  }, 280);
}

function showCard(): void {
  toast.custom(() => <LiveCallCard session={getSession()} onDemo={playDemo} />, {
    id: CARD_TOAST_ID,
    duration: Number.POSITIVE_INFINITY,
    unstyled: true,
    dismissible: false,
  });
}

function TalkToTimon(): ReactElement | null {
  const s = getSession();
  const snap = useSyncExternalStore(s.subscribe, s.snapshot, s.snapshot);
  const { expanded, forceLabel } = useNavChrome();
  if (snap.enabled !== true && snap.phase === 'idle') return null;
  const inCall = snap.phase !== 'idle';
  const label = inCall ? t('live.nav.inCall') : t('live.nav.talk');
  return (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts="Alt+Shift+T"
      title={expanded || forceLabel ? t('live.nav.shortcut') : label}
      onClick={() => { if (snap.cardOpen) s.closeCard(); else s.openCard(); }}
      className={cn(
        'flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-md px-3 py-2 text-left text-[12.5px] transition-colors',
        inCall ? 'bg-primary/10 text-primary hover:bg-primary/15' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <AudioLines className="size-4 shrink-0" aria-hidden />
      {(expanded || forceLabel) && <span className="truncate">{label}</span>}
    </button>
  );
}

export const liveClient: BundledClientPlugin = {
  module: '@timon/live',
  apply(ctx) {
    const s = getSession();
    void s.refreshStatus();
    ctx.register({ slot: 'nav.footer' }, TalkToTimon);

    // The card follows the session, not a component: open, it stays open
    // across pages until the person closes it.
    let shown = false;
    ctx.onDispose(s.subscribe(() => {
      const open = s.snapshot().cardOpen;
      if (open && !shown) { shown = true; showCard(); }
      if (!open && shown) { shown = false; toast.dismiss(CARD_TOAST_ID); }
    }));

    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.code !== 'KeyT') return;
      e.preventDefault();
      if (s.snapshot().cardOpen) s.closeCard(); else s.openCard();
    };
    const onFocus = () => { void s.refreshStatus(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('focus', onFocus);
    ctx.onDispose(() => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('focus', onFocus);
      s.abandon();
      toast.dismiss(CARD_TOAST_ID);
      session = null;
    });
  },
};
