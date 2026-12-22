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
import { presentEngineConsent } from '@/components/dictation/engine-consent-card';
import { dictationLang } from '@/lib/dictation/recognition';
import { chainDeclaration, chainEngine, chainLocality, type ChainParts } from '@/lib/live/chain';
import { desktopSpeaker, installedVoices, voiceBridge } from '@/lib/live/desktop-speaker';
import { simulatedEngine, type DemoScript } from '@/lib/live/engine';
import { dictationListener, dictationPartOf, liveDictationRoute, playCue, readLines, serverThinker, streamLevels, systemSpeaker } from '@/lib/live/parts';
import { REALTIME_ENGINE_ID, realtimeEngine, webrtcWire } from '@/lib/live/realtime';
import { chooseLiveEngine, liveEngines, registerLiveEngine, type LiveEngineEntry } from '@/lib/live/registry';
import { createLiveSession, type ChosenEngine, type LiveAnnouncement, type LiveFetch, type LiveSession, type LiveSnapshot } from '@/lib/live/session';
import { chooseLiveSpeaker, expectedLiveSpeaker, liveSpeakers, registerLiveSpeaker, type LiveSpeakerEntry } from '@/lib/live/speakers';
import { desktopWaker } from '@/lib/live/waker';
import { LiveCallCard, type EnginesView } from './live/call-card';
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
    if (init?.onLine && res.body && res.headers.get('content-type')?.includes('ndjson')) {
      return { ok: res.ok, status: res.status, body: await readLines(res.body, init.onLine) };
    }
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
    actions: { tests: t('live.demo.actionTests'), docs: t('live.demo.actionDocs') },
  };
}

/** One sentence about a finished job, from the facts the server handed over. */
function phrase(a: LiveAnnouncement): string {
  const project = a.projectName ?? a.project;
  const failures = Array.isArray(a.summary.failures) ? (a.summary.failures as Array<{ title?: unknown }>) : [];
  const title = typeof failures[0]?.title === 'string' ? failures[0].title : '';
  if (typeof a.summary.total === 'number' && typeof a.summary.failed === 'number' && title) {
    return t('live.say.testFailure', { project, failed: a.summary.failed, total: a.summary.total, title });
  }
  return t('live.say.failure', { project, agent: a.agentName ?? a.agent });
}

/** What Timon says when the chain's dialogue gives no answer: the call goes on, nothing started. */
function failLine(code: string): string {
  if (code.startsWith('listener:')) return t('live.chain.micLost');
  if (code === 'live_dialogue_unavailable') return t('live.chain.noDialogue');
  if (code === 'cut_before_work') return t('live.chain.cutBeforeWork');
  return t('live.chain.noAnswer');
}

const windowTimers = { setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, ms), clearTimeout: (h: unknown) => window.clearTimeout(h as number) };

// The chain's parts are read once per choice, so the engine created is the one that was judged.
/**
 * The wait after a phrase before Timon thinks about it: hardly any when the
 * phrase sounds finished, longer when it stops in the middle ("and to Paul…").
 * Measured on recorded French conversations: people answer each other 0.4 s
 * after a turn (median), while a third of the pauses inside a turn last over 0.8 s,
 * so no single wait is right for both.
 */
const FINISHED_HOLD_MS = 100;
const UNFINISHED_HOLD_MS = 1_300;

let dialogueReady = false;
let chainParts: ChainParts | null = null;
let chainNotes: string[] = [];
/** What the engines panel shows of the chain's parts, from the last reading. */
let chainView: { dictation: string | null; voice: string | null } = { dictation: null, voice: null };

function readChainParts(rule: LiveSnapshot['rule']): ChainParts | null {
  chainNotes = [];
  const named = liveDictationRoute(rule.parts.dictation);
  if (named.passedOver) chainNotes.push(t('live.engine.partPassedOver', { part: t('live.engine.part.dictation'), name: rule.parts.dictation }));
  const listener = dictationListener(presentEngineConsent, { nearVoice: rule.nearVoice, route: named.route });
  const voice = chooseLiveSpeaker(rule.parts.voice, rule.parts.voiceName);
  if (voice.unknown || (rule.parts.voice && voice.entry?.id !== rule.parts.voice)) {
    chainNotes.push(t('live.engine.partPassedOver', { part: t('live.engine.part.voice'), name: rule.parts.voice }));
  }
  const provider = getSession().snapshot().dialogueProvider;
  if (provider && 'note' in provider && provider.note) chainNotes.push(t('live.engine.dialoguePassedOver', { reason: provider.note }));
  chainView = { dictation: listener ? listener.part : null, voice: voice.entry?.label ?? null };
  // On the desktop, a small local model listens for "Timon" during standby (once downloaded).
  return listener && voice.speaker
    ? { listener, speaker: voice.speaker, thinker: serverThinker(liveFetch, { lang: () => dictationLang() }), waker: desktopWaker(() => dictationLang()) }
    : null;
}

/**
 * The product's voices: the desktop's local one once it is downloaded, then
 * the system's, through the browser.
 */
function productSpeakers(installed: ReturnType<typeof installedVoices>): LiveSpeakerEntry[] {
  return [{
    id: 'desktop',
    get label() { return t('live.engine.desktopVoice'); },
    locality: 'local',
    available: ({ voiceName }) => installed.fitting(dictationLang(), voiceName) !== null,
    create: ({ voiceName }) => {
      const bridge = voiceBridge();
      const fit = installed.fitting(dictationLang(), voiceName);
      if (!bridge || !fit) return null;
      return desktopSpeaker({
        bridge,
        language: () => dictationLang(),
        ...fit,
        // "Everything on this machine" holds to the end: a broken voice is then a silent one.
        fallback: () => (getSession().snapshot().rule.localOnly ? null : systemSpeaker({ voiceName })),
        cue: playCue,
      });
    },
  }, {
    id: 'system',
    get label() { return t('live.engine.systemVoice'); },
    // A browser may route its voices to an online service: Timon cannot tell.
    locality: 'unknown',
    create: ({ voiceName }) => systemSpeaker({ voiceName }),
  }];
}

/** Everything the engines panel lists: engines in their order, the chain's parts, the rule. */
function describeEngines(): EnginesView {
  const snap = getSession().snapshot();
  // In a call, the parts it uses; otherwise what a call would use now (nothing is opened to tell).
  const inCall = snap.phase !== 'idle';
  const route = liveDictationRoute(snap.rule.parts.dictation).route;
  const preview = route.startsWith('unavailable') ? null : dictationPartOf(route);
  return {
    // The order a call follows: an engine used only when named is not in it otherwise.
    engines: liveEngines().filter((e) => e.id !== REALTIME_ENGINE_ID || snap.rule.preferred === e.id).map((e) => ({ id: e.id, label: e.label })),
    preferred: snap.rule.preferred,
    localOnly: snap.rule.localOnly,
    nearVoice: snap.rule.nearVoice,
    dictation: inCall ? chainView.dictation : preview,
    voices: liveSpeakers().map((v) => ({ id: v.id, label: v.label })),
    voice: inCall ? chainView.voice : expectedLiveSpeaker(snap.rule.parts.voice, snap.rule.parts.voiceName)?.label ?? null,
    voiceName: snap.rule.parts.voiceName,
    dialogue: snap.dialogueProvider,
  };
}

/** The product's engines: the chain first, the simulation as the last resort. */
function productEngines(): LiveEngineEntry[] {
  const chain: LiveEngineEntry = {
    id: 'chain',
    get label() { return t('live.engine.chain'); },
    locality: () => (chainParts ? chainLocality(chainParts) : 'unknown'),
    declaration: () => (chainParts ? chainDeclaration(chainParts) : { id: 'chain' }),
    async availability() {
      if (!dialogueReady) return { ok: false, reason: 'no-dialogue' };
      if (!chainParts) return { ok: false, reason: chainView.voice ? 'no-dictation' : 'no-voice' };
      return { ok: true };
    },
    create: () => chainEngine(chainParts as ChainParts, failLine, { holdMs: UNFINISHED_HOLD_MS, settledMs: FINISHED_HOLD_MS, lang: () => dictationLang(), askStop: () => t('live.chain.askStop') }),
  };
  const simulation: LiveEngineEntry = {
    id: 'simulation',
    get label() { return t('live.engine.simulation'); },
    locality: () => 'local',
    declaration: () => ({ id: 'simulation' }),
    availability: async () => ({ ok: true }),
    create: () => simulatedEngine(demoScript(), windowTimers),
  };
  // One speech model at the provider. The person's voice leaves this computer and it draws on their
  // plan: only when the settings name it, never picked by `auto`.
  const realtime: LiveEngineEntry = {
    id: REALTIME_ENGINE_ID,
    get label() { return t('live.engine.realtime'); },
    locality: () => 'remote',
    declaration: () => ({ id: REALTIME_ENGINE_ID }),
    async availability() {
      const snap = getSession().snapshot();
      if (snap.rule.preferred !== REALTIME_ENGINE_ID) return { ok: false, reason: 'not-chosen' };
      return snap.realtime ? { ok: true } : { ok: false, reason: 'no-codex' };
    },
    create: () => realtimeEngine({
      wire: webrtcWire(liveFetch, { lang: () => dictationLang(), levels: streamLevels }),
      thinker: dialogueReady ? serverThinker(liveFetch, { lang: () => dictationLang() }) : null,
      askStop: () => t('live.chain.askStop'),
      notice: (why) => t(why === 'no-dialogue' ? 'live.chain.noDialogue' : why === 'no-answer' ? 'live.chain.noAnswer' : `live.realtime.${why}`),
    }),
  };
  return [chain, simulation, realtime];
}

async function chooseEngine(rule: LiveSnapshot['rule'], dialogue: boolean): Promise<ChosenEngine | null> {
  dialogueReady = dialogue;
  // Read before the rule runs: the chain's locality is that of its parts.
  chainParts = readChainParts(rule);
  const choice = await chooseLiveEngine(rule);
  if (!choice.entry) return null;
  return {
    engine: choice.entry.create(),
    declaration: choice.entry.declaration(),
    label: choice.entry.label,
    strictLocal: rule.localOnly,
    passedOver: choice.skipped.map((s) => t('live.engine.passedOver', { engine: s.label, reason: t(`live.engine.why.${s.reason}`) })),
    // The parts' notes belong to the chain alone.
    notes: choice.entry.id === 'chain' ? chainNotes : [],
  };
}

let session: LiveSession | null = null;

function getSession(): LiveSession {
  session ??= createLiveSession({
    fetch: liveFetch,
    engine: chooseEngine,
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
  toast.custom(() => <LiveCallCard session={getSession()} onDemo={playDemo} describeEngines={describeEngines} />, {
    id: CARD_TOAST_ID,
    // Its own corner of the app's single toaster: in the top-right stack, the
    // consent cards a call's first dictation opens (the engine's, the local
    // model's) would land on top of the card and hide the conversation.
    position: 'bottom-right',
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
    for (const entry of productEngines()) ctx.onDispose(registerLiveEngine(entry));
    const installed = installedVoices();
    void installed.refresh();
    ctx.onDispose(installed.watch());
    for (const entry of productSpeakers(installed)) ctx.onDispose(registerLiveSpeaker(entry));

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
    const onFocus = () => { void s.refreshStatus(); void installed.refresh(); };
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
