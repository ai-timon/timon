/**
 * The real-time voice of a call: one speech model that hears, thinks and
 * speaks, reached through the Codex CLI's app server with the person's own
 * ChatGPT sign-in. Timon holds no key for it.
 *
 * The sound goes straight between the window and the provider (WebRTC); the
 * daemon only trades the session offer, passes texts, and ends the session
 * with the call. What the model hands over comes back to the window, goes
 * through the dialogue step and the ledger's checks, like any other proposal.
 *
 * Codex would also start a turn of its own for each hand-over, with the
 * person's connectors and MCP servers. That work would escape Timon, so the
 * thread has no tool, no server and no folder to work in, a turn is
 * interrupted as it starts, and the session ends if one uses a tool anyway.
 *
 * The app server marks this protocol experimental: every failure is reported
 * by kind, and the call goes on in writing.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import type { DialogueTarget } from './dialogue.js';

/** The part of a child process the session uses. */
export type AppServerProcess = {
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  on(event: 'exit' | 'error', listener: () => void): unknown;
  /** Ends the process and what it started. */
  kill(): unknown;
};

/** `kind` is a fixed word, safe to log and to show: never the provider's text, which may repeat what was said. */
export class RealtimeFailure extends Error {
  constructor(readonly kind: 'closed' | 'refused' | 'sign-in' | 'start' | 'timeout' | 'tool') { super(`real-time voice: ${kind}`); }
}

/** Codex features this session has no use for: each one is a way to act, to read, or to run something. */
const OFF = [
  'apps', 'browser_use', 'browser_use_external', 'computer_use', 'goals', 'hooks', 'image_generation', 'memories', 'multi_agent',
  'plugins', 'remote_plugin', 'shell_tool', 'skill_mcp_dependency_install', 'tool_suggest', 'unified_exec', 'view_image',
];
/** The app server's launch, before any thread: nothing switched on by the person's own configuration. */
export const APP_SERVER_ARGS: readonly string[] = ['app-server', ...OFF.flatMap((name) => ['-c', `features.${name}=false`]), '-c', 'web_search="disabled"', '-c', 'notify=[]'];
/** What a turn may show without having acted. */
const HARMLESS_ITEMS = new Set(['userMessage', 'agentMessage', 'reasoning', 'plan']);
/** Time left to the provider to close its side before the process ends. */
const FAREWELL_MS = 400;

const ANSWER_MS = 25_000;
/** A session forgotten open would keep using the person's plan. */
const MAX_SESSION_MS = 60 * 60_000;
const MAX_TARGETS = 40;
const MAX_AGENTS = 20;

export function realtimePrompt(targets: readonly DialogueTarget[], lang: string | undefined): string {
  const allowed = targets.slice(0, MAX_TARGETS).map((t) => `- ${t.project}: ${t.agents.slice(0, MAX_AGENTS).join(', ') || '(no agent)'}`).join('\n') || '- (none)';
  return [
    'You are Timon, speaking with the person in a live call while agents work for them. Speak as Timon in the first person.',
    `Answer in the language the person speaks${lang ? ` (their settings say ${lang})` : ''}. Use the formal address in languages that have one (in French, always the vouvoiement).`,
    'Talk the way a warm, quick colleague talks on the phone: usually one sentence, two at most. Answer at once. Never repeat back what the person said.',
    'Let the person finish: when they stop mid-thought, wait for the rest.',
    'When they plainly speak to someone else, or people talk among themselves, stay silent until your name is said. When the person says only "Timon", answer at once that you are listening.',
    'A bare "stop" pauses: ask in one short sentence whether to step back or to stop the work under way for good.',
    'Delegate only when the person clearly asks an agent to read, check or review something in one of the projects below. Then say only that you are passing it on: the backend says itself whether it was recorded. Never delegate small talk, opinions, complaints or a goodbye.',
    'You can only talk and hand over that read-only work: never say you will report a problem to someone, change a setting or do anything else.',
    `Projects and their agents:\n${allowed}`,
  ].join('\n');
}

type Message = { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { message?: unknown } };

function failureOf(message: unknown): RealtimeFailure {
  return new RealtimeFailure(typeof message === 'string' && /api key|auth|log ?in|sign ?in|401|403/i.test(message) ? 'sign-in' : 'refused');
}

export function realtimeSessions(deps: { spawn: (cwd: string) => AppServerProcess; answerMs?: number; maxMs?: number }) {
  type Session = { threadId: string; call: (method: string, params: object) => Promise<Record<string, unknown>>; close: () => void };
  const sessions = new Map<string, Session>();
  /** Calls whose session is being set up: `true` once their call ended meanwhile. */
  const opening = new Map<string, { ended: boolean; close: () => void }>();
  const answerMs = deps.answerMs ?? ANSWER_MS;

  async function open(callId: string, sdp: string, prompt: string): Promise<string> {
    end(callId);
    const cwd = mkdtempSync(join(tmpdir(), 'timon-live-voice-'));
    const clean = (): void => { try { rmSync(cwd, { recursive: true, force: true }); } catch { /* still held by the process: a temporary folder */ } };
    let proc: AppServerProcess;
    try { proc = deps.spawn(cwd); } catch { clean(); throw new RealtimeFailure('start'); }
    const waiting = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>();
    let seq = 0;
    let closed = false;
    let buffer = '';
    let answered: { resolve: (sdp: string) => void; reject: (e: Error) => void } | null = null;
    let life: ReturnType<typeof setTimeout> | null = null;
    let thread: string | null = null;
    const ended = new Set<unknown>();

    const close = (why: RealtimeFailure = new RealtimeFailure('closed')): void => {
      if (closed) return;
      closed = true;
      if (life) clearTimeout(life);
      if (sessions.get(callId)?.close === closeSession) sessions.delete(callId);
      for (const w of waiting.values()) w.reject(why);
      waiting.clear();
      answered?.reject(why);
      answered = null;
      const kill = (): void => { try { proc.kill(); } catch { /* already gone */ } };
      // Nothing may act a moment longer.
      if (!thread || why.kind === 'tool') { kill(); return; }
      // The provider is told first: the sound does not pass here, ending the process alone might leave it open.
      seq += 1;
      try { proc.stdin.write(`${JSON.stringify({ id: seq, method: 'thread/realtime/stop', params: { threadId: thread } })}\n`); } catch { /* already gone */ }
      setTimeout(kill, FAREWELL_MS);
    };
    const closeSession = (): void => close();
    const write = (message: object): void => { if (!closed) proc.stdin.write(`${JSON.stringify(message)}\n`); };
    const call: Session['call'] = (method, params) => new Promise((resolve, reject) => {
      if (closed) { reject(new RealtimeFailure('closed')); return; }
      seq += 1;
      const id = seq;
      const timer = setTimeout(() => { if (waiting.delete(id)) reject(new RealtimeFailure('timeout')); }, answerMs);
      waiting.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      write({ id, method, params });
    });
    const receive = (m: Message): void => {
      if (m.id !== undefined && !m.method) {
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.error) w?.reject(failureOf(m.error.message));
        else w?.resolve(m.result ?? {});
        return;
      }
      // The app server asks for something (an approval, a tool): this session grants nothing.
      if (m.id !== undefined) { write({ id: m.id, error: { code: -32601, message: 'not available in this session' } }); return; }
      if (m.method === 'thread/realtime/sdp' && typeof m.params?.sdp === 'string') { answered?.resolve(m.params.sdp); answered = null; }
      else if (m.method === 'thread/realtime/error') { answered?.reject(failureOf(m.params?.message)); answered = null; }
      else if (m.method === 'thread/realtime/closed') close();
      else if (m.method === 'turn/started') {
        const turnId = (m.params?.turn as { id?: unknown } | undefined)?.id;
        call('turn/interrupt', { threadId: m.params?.threadId, turnId }).catch(() => {
          // Refused because the turn was already over is fine; a turn that cannot be stopped is not.
          if (!ended.has(turnId)) close(new RealtimeFailure('tool'));
        });
      } else if (m.method === 'turn/completed') {
        ended.add((m.params?.turn as { id?: unknown } | undefined)?.id);
      } else if (m.method === 'mcpServer/startupStatus/updated') {
        // None should start: a feature renamed by a Codex update would show here first.
        if (m.params?.status === 'starting' || m.params?.status === 'ready') { console.warn('[live] real-time voice ended: its provider started a tool server'); close(new RealtimeFailure('tool')); }
      } else if (m.method === 'item/started') {
        const type = (m.params?.item as { type?: unknown } | undefined)?.type;
        if (typeof type === 'string' && !HARMLESS_ITEMS.has(type)) { console.warn('[live] real-time voice ended: its provider used a tool'); close(new RealtimeFailure('tool')); }
      }
    };

    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk: string) => {
      buffer += chunk;
      for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        let message: Message | null = null;
        try { message = JSON.parse(line) as Message; } catch { /* not a protocol line */ }
        if (message && typeof message === 'object') receive(message);
      }
    });
    // Drained, never logged: it may hold what was said.
    proc.stderr.resume();
    proc.stdin.on('error', () => close());
    proc.on('error', () => { close(new RealtimeFailure('start')); clean(); });
    proc.on('exit', () => { close(); clean(); });

    const state = { ended: false, close: closeSession };
    opening.set(callId, state);
    try {
      await call('initialize', { clientInfo: { name: 'timon', title: 'Timon', version: '1' }, capabilities: { experimentalApi: true } });
      write({ method: 'initialized' });
      // The person's MCP servers start with a thread: each one is switched off by its name, or there is no thread.
      const { config } = await call('config/read', { includeLayers: false }) as { config?: { mcp_servers?: unknown } };
      if (!config || typeof config !== 'object') throw new RealtimeFailure('refused');
      const servers = config.mcp_servers && typeof config.mcp_servers === 'object' ? Object.keys(config.mcp_servers) : [];
      const started = await call('thread/start', {
        ephemeral: true, sandbox: 'read-only', approvalPolicy: 'never', cwd, environments: [], dynamicTools: [],
        config: servers.length > 0 ? { mcp_servers: Object.fromEntries(servers.map((name) => [name, { enabled: false }])) } : {},
      });
      const threadId = (started.thread as { id?: unknown } | undefined)?.id;
      if (typeof threadId !== 'string') throw new RealtimeFailure('refused');
      thread = threadId;
      const answer = new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => { answered = null; reject(new RealtimeFailure('timeout')); }, answerMs);
        answered = {
          resolve: (v) => { clearTimeout(timer); resolve(v); },
          reject: (e) => { clearTimeout(timer); reject(e); },
        };
      });
      answer.catch(() => undefined);
      await call('thread/realtime/start', {
        threadId, outputModality: 'audio', version: 'v3', transport: { type: 'webrtc', sdp }, prompt,
        // The person's Codex context stays out of the call, and Codex's own answers out of the voice.
        includeStartupContext: false, clientManagedHandoffs: true,
      });
      const remote = await answer;
      if (state.ended || closed) throw new RealtimeFailure('closed');
      sessions.set(callId, { threadId, call, close: closeSession });
      life = setTimeout(closeSession, deps.maxMs ?? MAX_SESSION_MS);
      life.unref?.();
      return remote;
    } catch (err) {
      close();
      throw err instanceof RealtimeFailure ? err : new RealtimeFailure('refused');
    } finally {
      if (opening.get(callId) === state) opening.delete(callId);
    }
  }

  /** `speech`: said aloud by the voice. `user`: words the person typed. False when the call has no session. */
  async function say(callId: string, kind: 'speech' | 'user', text: string): Promise<boolean> {
    const session = sessions.get(callId);
    if (!session) return false;
    if (kind === 'speech') await session.call('thread/realtime/appendSpeech', { threadId: session.threadId, text });
    else await session.call('thread/realtime/appendText', { threadId: session.threadId, text, role: 'user' });
    return true;
  }

  function end(callId: string): void {
    const pending = opening.get(callId);
    if (pending) { pending.ended = true; pending.close(); }
    sessions.get(callId)?.close();
  }

  return { open, say, end, closeAll: (): void => { for (const id of [...opening.keys(), ...sessions.keys()]) end(id); } };
}

export type RealtimeSessions = ReturnType<typeof realtimeSessions>;
