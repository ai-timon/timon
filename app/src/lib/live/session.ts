/**
 * The Live session: the one conversation with Timon this window holds, kept
 * outside React so that changing page, remounting the navigation or closing
 * the card never cuts it. Screens only read it (`subscribe` / `snapshot`) and
 * send it commands.
 *
 * Every call has its own generation: whatever answer arrives after a hang-up
 * or a new call belongs to a call that is gone and is dropped, and a call the
 * server granted after the person hung up is abandoned at once. Server calls
 * of one call run in order, so a proposal always reaches the server after the
 * turn that backs it.
 *
 * What may be said about finished work is the server's decision: at each
 * pause the session asks for the next announcement, and only then phrases it.
 */
import type { EngineProposal, EngineTurn, LiveEngine, SpeakOutcome } from './engine';
import type { EngineDeclaration } from './registry';

/** The engine the rule picked for a call, and what the server is told of it. */
export type ChosenEngine = {
  engine: LiveEngine;
  declaration: EngineDeclaration;
  label: string;
  /** Everything on this machine, or no call: the server checks it too. */
  strictLocal: boolean;
  /** Labels of the engines passed over before this one. */
  passedOver: string[];
  /** Parts named in the settings that could not be used, already phrased. */
  notes?: string[];
};

/** The chain's parts the settings name; empty: the default one. */
export type PartsRule = { dictation: string; voice: string; voiceName: string };

/** Who holds the dialogue, as the daemon tells it. */
export type DialogueProviderView = { backend: string; model: string | null; note: string | null } | { unavailable: string } | null;

export type LivePhase = 'idle' | 'opening' | 'live' | 'closing';

export type LiveJob = {
  id: string;
  requestId: string;
  project: string;
  agent: string;
  /** What a person reads; the id when the server knows no other name. */
  projectName?: string;
  agentName?: string;
  kind: string;
  action: string;
  state: 'reserved' | 'dispatching' | 'running' | 'uncertain' | 'done' | 'stopped' | 'frozen';
  verdict: 'success' | 'failure' | 'blocked' | 'refused' | 'reviewed' | 'to_verify' | null;
  result: Record<string, unknown> | null;
  policy: 'never' | 'on_failure';
  announceState: 'none' | 'pending' | 'reserved' | 'delivered' | 'uncertain';
  announceHere: boolean;
  createdAt: number;
  updatedAt: number;
};

export type LiveBubble = { id: string; role: 'user' | 'assistant' | 'notice'; text: string; spoken?: boolean; journalOnly?: boolean };

export type LiveAnnouncement = { id: string; jobId: string; project: string; agent: string; projectName?: string; agentName?: string; verdict: string; summary: Record<string, unknown> };

export type LiveSnapshot = {
  /** null until the server answered. */
  enabled: boolean | null;
  simulatedExecutor: boolean;
  cardOpen: boolean;
  phase: LivePhase;
  callId: string | null;
  engine: LiveEngine['id'] | null;
  /** The engine's name for a person, and whether it listens through a real microphone. */
  engineLabel: string;
  realMicrophone: boolean;
  /** Whether the daemon has a provider for the chain's dialogue. */
  dialogue: boolean;
  /** Whether the daemon can open the real-time voice. */
  realtime: boolean;
  /** The rule the daemon sets: an engine id or `auto`, "local only", and "only the voice near the microphone". */
  rule: { preferred: string; localOnly: boolean; nearVoice: boolean; parts: PartsRule };
  dialogueProvider: DialogueProviderView;
  bubbles: LiveBubble[];
  jobs: LiveJob[];
  partial: string;
  userSpeaking: boolean;
  speaking: boolean;
  /** Timon waits in silence for its name. */
  standby: boolean;
  error: string;
};

/** `onLine` gets each line of a reply sent in several (NDJSON) as it arrives; `body` is then the last one. */
export type LiveFetch = (path: string, init?: { method?: string; body?: unknown; onLine?: (line: Record<string, unknown>) => void }) => Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>;

export type SessionDeps = {
  fetch: LiveFetch;
  /** The engine for a new call under the current rule, or null when none can run. */
  engine: (rule: LiveSnapshot['rule'], dialogue: boolean) => Promise<ChosenEngine | null> | ChosenEngine | null;
  deviceId: () => string;
  /** Phrases a server announcement in the interface's language. */
  phrase: (announcement: LiveAnnouncement) => string;
  /** Phrases a refusal or a fixed notice. */
  notice: (key: 'accepted' | 'refused' | 'closedElsewhere' | 'disabled' | 'openFailed' | 'noEngine' | 'fallback' | 'unreachable', vars?: Record<string, string | number>) => string;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
  pollMs?: number;
};

const INITIAL: LiveSnapshot = {
  enabled: null, simulatedExecutor: false, cardOpen: false, phase: 'idle', callId: null, engine: null,
  engineLabel: '', realMicrophone: false, dialogue: false, dialogueProvider: null, realtime: false,
  rule: { preferred: 'auto', localOnly: false, nearVoice: true, parts: { dictation: '', voice: '', voiceName: '' } },
  bubbles: [], jobs: [], partial: '', userSpeaking: false, speaking: false, standby: false, error: '',
};

/** Unanswered polls (one a second) after which a call whose sound leaves this window is closed. */
const SILENT_POLLS = 10;
const POLL_TIMEOUT_MS = 5_000;

export type LiveSession = ReturnType<typeof createLiveSession>;

function readProvider(raw: unknown): DialogueProviderView {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.unavailable === 'string') return { unavailable: r.unavailable };
  if (typeof r.backend !== 'string') return null;
  return { backend: r.backend, model: typeof r.model === 'string' ? r.model : null, note: typeof r.note === 'string' ? r.note : null };
}

export function createLiveSession(deps: SessionDeps) {
  let state: LiveSnapshot = INITIAL;
  const listeners = new Set<() => void>();
  let generation = 0;
  let engine: LiveEngine | null = null;
  let poll: unknown = null;
  let queue: Promise<unknown> = Promise.resolve();
  let seenProposals = new Set<string>();
  let announcing = false;
  let polling = false;
  /** Polls in a row the daemon did not answer. */
  let silent = 0;

  function set(patch: Partial<LiveSnapshot>): void {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function bubble(b: Omit<LiveBubble, 'id'> & { id?: string }): void {
    const id = b.id ?? `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    set({ bubbles: [...state.bubbles.filter((x) => x.id !== id), { ...b, id }].slice(-200) });
  }

  /** Runs `step` after the previous server call of this call, unless the
   *  call is gone by then. */
  function inOrder(gen: number, step: () => Promise<void>): Promise<void> {
    const run = queue.then(() => (gen === generation ? step() : undefined)).catch(() => undefined);
    queue = run;
    return run;
  }

  function stopPolling(): void {
    if (poll !== null) deps.clearInterval(poll);
    poll = null;
  }

  /** Ends the call on this side now: no more capture, no more sound. */
  function teardown(): void {
    generation += 1;
    stopPolling();
    engine?.stop();
    engine = null;
    seenProposals = new Set();
    announcing = false;
    set({ phase: 'idle', callId: null, engine: null, engineLabel: '', realMicrophone: false, partial: '', userSpeaking: false, speaking: false, standby: false });
  }

  async function refreshStatus(): Promise<void> {
    const res = await deps.fetch('/status');
    if (!res.ok) { set({ enabled: false }); return; }
    const executor = res.body.executor as { simulated?: boolean } | undefined;
    const rule = res.body.engine as { preferred?: unknown; localOnly?: unknown; nearVoice?: unknown; parts?: Record<string, unknown> } | undefined;
    const part = (key: keyof PartsRule): string => (typeof rule?.parts?.[key] === 'string' ? (rule.parts[key] as string) : '');
    set({
      enabled: res.body.enabled === true,
      simulatedExecutor: executor?.simulated === true,
      dialogue: res.body.dialogue === true,
      realtime: res.body.realtime === true,
      dialogueProvider: readProvider(res.body.dialogueProvider),
      rule: {
        preferred: typeof rule?.preferred === 'string' && rule.preferred ? rule.preferred : 'auto',
        localOnly: rule?.localOnly === true,
        nearVoice: rule?.nearVoice !== false,
        parts: { dictation: part('dictation'), voice: part('voice'), voiceName: part('voiceName') },
      },
    });
  }

  async function loadThread(): Promise<void> {
    const res = await deps.fetch('/thread');
    if (!res.ok) return;
    const messages = (res.body.messages as Array<{ callId: string; turnId: string; role: 'user' | 'assistant'; text: string; journalOnly: boolean }>) ?? [];
    const jobs = (res.body.jobs as LiveJob[]) ?? [];
    set({
      bubbles: messages.map((m) => ({ id: `${m.callId}:${m.turnId}`, role: m.role, text: m.text, ...(m.journalOnly ? { journalOnly: true } : {}) })),
      jobs,
    });
  }

  async function onTurn(gen: number, callId: string, turn: EngineTurn): Promise<void> {
    bubble({ id: `${callId}:${turn.turnId}`, role: turn.role, text: turn.text });
    await inOrder(gen, async () => {
      const res = await deps.fetch(`/calls/${callId}/turns`, { method: 'POST', body: turn });
      if (res.ok && res.body.journalOnly === true) bubble({ id: `${callId}:${turn.turnId}`, role: turn.role, text: turn.text, journalOnly: true });
    });
  }

  async function onProposal(gen: number, callId: string, proposal: EngineProposal): Promise<void> {
    // A repeated engine event is dropped before it can take any words.
    if (seenProposals.has(proposal.proposalKey)) return;
    seenProposals.add(proposal.proposalKey);
    await inOrder(gen, async () => {
      if (state.phase !== 'live') return;
      const res = await deps.fetch(`/calls/${callId}/proposals`, { method: 'POST', body: proposal });
      if (gen !== generation) return;
      if (!res.ok) {
        const text = deps.notice('refused', { reason: String(res.body.error ?? res.status) });
        bubble({ role: 'notice', text });
        return;
      }
      const jobs = (res.body.jobs as LiveJob[]) ?? [];
      mergeJobs(jobs);
      // Said only now: the server has recorded the request.
      void say(gen, deps.notice('accepted', { count: jobs.length, project: jobs[0]?.projectName ?? proposal.project }));
    });
  }

  function mergeJobs(jobs: readonly LiveJob[]): void {
    const byId = new Map(state.jobs.map((j) => [j.id, j]));
    for (const job of jobs) byId.set(job.id, job);
    set({ jobs: [...byId.values()].sort((a, b) => b.createdAt - a.createdAt) });
  }

  async function say(gen: number, text: string): Promise<SpeakOutcome> {
    if (!engine || gen !== generation) return 'stopped';
    const callId = state.callId;
    const turnId = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    bubble({ id: `${callId}:${turnId}`, role: 'assistant', text, spoken: true });
    // What Timon said belongs to the thread's record like the rest.
    void inOrder(gen, async () => { await deps.fetch(`/calls/${callId}/turns`, { method: 'POST', body: { turnId, role: 'assistant', text } }); });
    return engine.speak(text);
  }

  /** One poll: the call still ours, the jobs, then, at a pause, what may be said. */
  async function tick(gen: number, callId: string): Promise<void> {
    if (polling) return;
    polling = true;
    try {
      // A daemon that hangs counts as one that does not answer.
      let late: ReturnType<typeof setTimeout> | undefined;
      const res = await Promise.race([
        deps.fetch(`/calls/${callId}`),
        new Promise<Awaited<ReturnType<LiveFetch>>>((resolve) => { late = setTimeout(() => resolve({ ok: false, status: 0, body: {} }), POLL_TIMEOUT_MS); }),
      ]).finally(() => clearTimeout(late));
      if (gen !== generation) return;
      if (!res.ok) {
        // A sound that goes straight to a provider would go on without the daemon: the call closes here once it is
        // gone for this account, or once the daemon has not answered for a while.
        silent += 1;
        if (engine?.capabilities.direct && ([401, 403, 404].includes(res.status) || silent >= SILENT_POLLS)) {
          bubble({ role: 'notice', text: deps.notice('unreachable') });
          teardown();
        }
        return;
      }
      silent = 0;
      mergeJobs((res.body.jobs as LiveJob[]) ?? []);
      const call = res.body.call as { status: string } | undefined;
      if (res.body.enabled === false) {
        bubble({ role: 'notice', text: deps.notice('disabled') });
        hangup();
        return;
      }
      if (call && call.status !== 'open' && state.phase === 'live') {
        // Another window or device of this account took the call.
        bubble({ role: 'notice', text: deps.notice('closedElsewhere') });
        teardown();
        return;
      }
      // On standby Timon stays silent: what it has to report waits until it is called back.
      if (state.phase !== 'live' || announcing || state.userSpeaking || state.speaking || state.standby) return;
      announcing = true;
      try {
        const next = await deps.fetch(`/calls/${callId}/announcements/next`, { method: 'POST', body: { userSpeaking: state.userSpeaking, playerBusy: state.speaking } });
        if (gen !== generation || !next.ok) return;
        const announcement = next.body.announcement as LiveAnnouncement | null;
        if (!announcement) return;
        const outcome = await say(gen, deps.phrase(announcement));
        // Only a voice that played to its end is confirmed; a cut one stays
        // "uncertain" on the server and is never read again.
        if (outcome === 'done' && gen === generation) {
          await deps.fetch(`/calls/${callId}/announcements/${announcement.id}/confirm`, { method: 'POST', body: {} });
        }
      } finally {
        announcing = false;
      }
    } finally {
      polling = false;
    }
  }

  async function start(): Promise<void> {
    if (state.phase !== 'idle') return;
    generation += 1;
    const gen = generation;
    set({ phase: 'opening', error: '', cardOpen: true });
    await refreshStatus();
    const chosen = await deps.engine(state.rule, state.dialogue);
    if (gen !== generation) return;
    if (!chosen) {
      set({ phase: 'idle', error: deps.notice('noEngine') });
      return;
    }
    const candidate = chosen.engine;
    const res = await deps.fetch('/calls', {
      method: 'POST',
      body: { deviceId: deps.deviceId(), engine: chosen.declaration, ...(chosen.strictLocal ? { strictLocal: true } : {}) },
    });
    const callId = (res.body.call as { id?: string } | undefined)?.id ?? null;
    if (gen !== generation) {
      // Hung up while the call was being granted: release it at once.
      if (res.ok && callId) void deps.fetch(`/calls/${callId}/close`, { method: 'POST', body: { mode: 'abandon' } });
      return;
    }
    if (!res.ok || !callId) {
      set({ phase: 'idle', error: deps.notice('openFailed', { reason: String(res.body.error ?? res.status) }) });
      return;
    }
    engine = candidate;
    set({ phase: 'live', callId, engine: candidate.id, engineLabel: chosen.label, realMicrophone: candidate.capabilities.realMicrophone });
    if (chosen.passedOver.length > 0) bubble({ role: 'notice', text: deps.notice('fallback', { skipped: chosen.passedOver.join(', '), engine: chosen.label }) });
    for (const note of chosen.notes ?? []) bubble({ role: 'notice', text: note });
    await candidate.start({
      turn: (turn) => { void onTurn(gen, callId, turn); },
      proposal: (proposal) => { void onProposal(gen, callId, proposal); },
      userSpeaking: (on, partial) => { if (gen === generation) set({ userSpeaking: on, partial: on ? partial : '' }); },
      speaking: (on) => { if (gen === generation) set({ speaking: on }); },
      microphoneLost: () => { if (gen === generation) set({ realMicrophone: false, userSpeaking: false, partial: '' }); },
      standby: (on) => { if (gen === generation) set({ standby: on, ...(on ? { userSpeaking: false, partial: '' } : {}) }); },
      forget: (turnId) => {
        if (gen !== generation) return;
        set({ bubbles: state.bubbles.filter((b) => b.id !== `${callId}:${turnId}`) });
        // After the turn's own post, so the erasure never comes first.
        void inOrder(gen, async () => { await deps.fetch(`/calls/${callId}/turns/${turnId}`, { method: 'DELETE' }); });
      },
    }, { callId });
    // Hung up while the engine was opening: nothing is left to watch.
    if (gen !== generation) return;
    silent = 0;
    poll = deps.setInterval(() => { void tick(gen, callId); }, deps.pollMs ?? 1000);
  }

  /** The person hangs up: capture and sound stop before anything else. The
   *  server keeps the last words for the journal only. */
  function hangup(): void {
    const callId = state.callId;
    if (state.phase === 'idle') return;
    teardown();
    if (callId) {
      void deps.fetch(`/calls/${callId}/close`, { method: 'POST', body: { mode: 'hangup' } })
        .then(() => deps.fetch(`/calls/${callId}/finish`, { method: 'POST', body: {} }));
    }
  }

  /** The context is gone (account switch, Live module unloaded): nothing
   *  more is written for this call, not even its last words. */
  function abandon(): void {
    const callId = state.callId;
    teardown();
    if (callId) void deps.fetch(`/calls/${callId}/close`, { method: 'POST', body: { mode: 'abandon' } });
    set({ bubbles: [], jobs: [], cardOpen: false });
  }

  return {
    snapshot: (): LiveSnapshot => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    refreshStatus,
    loadThread,
    start,
    hangup,
    abandon,
    /** The person calls Timon back from standby with a gesture, not its name. */
    wake(): void {
      if (state.phase === 'live' && state.standby) engine?.wake?.();
    },
    /** Words typed (or injected) while a call is open. */
    hear(text: string): void {
      if (state.phase !== 'live' || !engine || !text.trim()) return;
      engine.hear(text.trim());
    },
    /** Shows the person speaking (simulated voice activity). */
    setUserSpeaking(on: boolean, partial = ''): void {
      if (state.phase === 'live') set({ userSpeaking: on, partial: on ? partial : '' });
    },
    interrupt(): void { engine?.interrupt(); },
    openCard(): void { set({ cardOpen: true }); void refreshStatus(); void loadThread(); },
    closeCard(): void { set({ cardOpen: false }); },
    async setPolicy(jobId: string, policy: 'never' | 'on_failure'): Promise<void> {
      if (!state.callId) return;
      const res = await deps.fetch(`/calls/${state.callId}/jobs/${jobId}/policy`, { method: 'POST', body: { policy, announceHere: policy === 'on_failure' } });
      if (res.ok) mergeJobs([res.body.job as LiveJob]);
    },
    async stopJob(jobId: string): Promise<void> {
      const res = await deps.fetch('/jobs/stop', { method: 'POST', body: { jobIds: [jobId] } });
      if (res.ok) mergeJobs((res.body.jobs as LiveJob[]) ?? []);
    },
    async eraseThread(): Promise<void> {
      if (state.phase !== 'idle') return;
      const res = await deps.fetch('/thread', { method: 'DELETE' });
      if (res.ok) set({ bubbles: [], jobs: [] });
    },
  };
}
