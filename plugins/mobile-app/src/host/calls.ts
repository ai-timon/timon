/**
 * Live voice calls. Timon holds the call (GPT-Live, opened by the Codex CLI) and reads the agent's
 * answer to the voice by itself. This module only chains Timon's own routes for a phone: open the
 * call, give the agent what was asked aloud, tell Timon which conversation will answer. The sound
 * goes straight from the phone to the voice service. The voice routes differ from one version of
 * Timon to the next: only `timon-calls.ts` knows them.
 */
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import type { Request, Router } from 'express';
import type { Context } from '../timon.js';
import { credentials } from './mobile.js';
import { isPhoneLanguage, PHONE_TEXTS, type PhoneLanguage } from './phone-texts.js';
import {
  CallError,
  fail,
  timonCalls,
  type Answer,
  type Ask,
  type ExpectedAnswer,
  type Line,
  type Opening,
  type SpokenRequest,
  type Voice,
} from './timon-calls.js';

const NAME = /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199}$/;

const TIMES = {
  /** How long a phone's question is held when nothing happened. */
  hold: 5_000,
  /** A phone that stopped asking for this long has left: the call is hung up. */
  idle: 45_000,
  sweep: 5_000,
  /** Before asking Timon again after a failed read, and how many times in a row. */
  retry: 1_000,
  failures: 5,
  /** Where Timon does not hold a read: between two reads of what the voice heard. */
  poll: 500,
  /** The same for the call itself, which it ends after 45 s of silence. */
  beat: 2_000,
  /** Codex can pass on one spoken request twice, a few seconds apart. Past this, it was repeated. */
  twice: 10_000,
  /** How long an ended call still says why. */
  keep: 60_000,
};

type Credentials = { authorization?: string; cookie?: string };
/** One request to Timon under the identity in `headers`. */
export type AskTimon = (headers: Credentials, ...request: Parameters<Ask>) => Promise<Answer>;
type Log = { info(message: string): void; warn(message: string): void };

type Turn = { role: 'user' | 'assistant'; text: string };
type Start = {
  sdp: string;
  agent: string;
  mission: string | null;
  language: PhoneLanguage;
  replace: boolean;
  name: string;
  history: Turn[];
};
type Given = { words: string; cut: string; at: number; mission: unknown };

type Call = {
  readonly id: string;
  readonly owner: string;
  readonly ask: Ask;
  readonly agent: string;
  readonly language: PhoneLanguage;
  readonly waiters: Set<() => void>;
  mission: string | null;
  state: 'opening' | 'live' | 'ended';
  revision: number;
  /** When the phone last asked. */
  seen: number;
  /** The requests given to the agent, one after the other. */
  sending: Promise<void>;
  /** What the agent was given lately. */
  given: Given[];
  error: string | null;
  asked: string | null;
  requests: number;
  line?: Line;
  opening?: Promise<void>;
  hungUp?: Promise<unknown>;
  sdp?: string;
  /** The revision that brought `sdp`: the phone gets it once. */
  sdpRevision: number;
  openedMs?: number;
};

/** The same words, whatever the case and the sentence marks a transcription puts around them. */
const wordsOf = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s.,;:!?…。、«»"“”'‘’]+/g, ' ') // french-ok: the quotes of a French transcription
    .trim() || text;

/** One request to the local daemon, with the phone's own identity and nothing more. */
export function localTimon(port: number, timeout = 120_000): AskTimon {
  return (headers, method, path, body) =>
    new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const request = http.request(
        {
          host: '127.0.0.1',
          port,
          method,
          path,
          timeout,
          headers: {
            ...headers,
            ...(payload && { 'content-type': 'application/json', 'content-length': payload.length }),
          },
        },
        async (response) => {
          const pieces: Buffer[] = [];
          try {
            for await (const piece of response) pieces.push(piece);
          } catch (e) {
            return reject(e);
          }
          let json: unknown;
          try {
            json = JSON.parse(Buffer.concat(pieces).toString('utf8'));
          } catch {
            // An empty or unexpected body: the status alone answers.
          }
          resolve({
            status: response.statusCode ?? 0,
            json: json && typeof json === 'object' ? (json as Answer['json']) : {},
          });
        },
      );
      request.on('timeout', () => request.destroy(new Error('daemon_timeout')));
      request.on('error', reject);
      request.end(payload);
    });
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const isName = (value: unknown): value is string => isText(value, 200) && NAME.test(value);
const isTurn = (value: unknown): value is Turn => {
  const { role, text } = (value ?? {}) as { role?: unknown; text?: unknown };
  return (role === 'user' || role === 'assistant') && typeof text === 'string';
};

function readStart(body: unknown): Start {
  const { sdp, agent, name, mission, language, history, replace } = (body ?? {}) as Record<string, unknown>;
  const turns = history ?? [];
  if (
    !isText(sdp, 64_000) ||
    !isName(agent) ||
    (mission != null && !isName(mission)) ||
    !isPhoneLanguage(language) ||
    (replace != null && typeof replace !== 'boolean') ||
    !Array.isArray(turns) ||
    !turns.every(isTurn)
  )
    throw fail('call_invalid', 400);
  return {
    sdp,
    agent,
    mission: mission ?? null,
    language,
    replace: replace === true,
    name: typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 80) : '',
    history: turns
      .slice(-20)
      .map(({ role, text }) => ({ role, text: text.trim().slice(0, 4_000) }))
      .filter(({ text }) => text),
  };
}

/** What the voice is told besides Timon's own prompt. */
function opening({ language, name, history }: Start, facts: Voice['facts']): Pick<Opening, 'history' | 'instructions'> {
  const items = [...history];
  // A history that ends on the person would be taken for a question to answer.
  if (items.at(-1)?.role === 'user') items.push({ role: 'assistant', text: '(Already handled in the chat.)' });
  return {
    history: items,
    instructions:
      `The user's interface language is ${PHONE_TEXTS[language].name}.` +
      facts(name) +
      ' The messages you start with are past and already handled. Say nothing until the user speaks.',
  };
}

export function createCalls({
  timon,
  log = { info() {}, warn() {} },
  times = {},
}: {
  timon: AskTimon;
  log?: Log;
  times?: Partial<typeof TIMES>;
}) {
  const time = { ...TIMES, ...times };
  const calls = new Map<string, Call>();
  const wait = (ms: number) => new Promise<void>((resolve) => void setTimeout(resolve, ms).unref());
  /** Read through a function: an `await` may have ended the call since the last look. */
  const over = (call: Call) => call.state === 'ended';

  function change(call: Call, values: Partial<Call>): void {
    Object.assign(call, values);
    call.revision++;
    for (const wake of [...call.waiters]) wake();
  }

  function end(call: Call, error: string | null = null): void {
    if (over(call)) return;
    change(call, { state: 'ended', error });
    // Without a line yet, `hold` hangs up as soon as Timon gives the call.
    if (call.line) hangUp(call, call.line);
    setTimeout(() => calls.delete(call.id), time.keep).unref();
  }
  function hangUp(call: Call, line: Line): void {
    call.hungUp = line
      .close()
      .catch(() => log.warn('[voice] Timon did not hear the hang-up; it ends an abandoned call by itself'));
  }

  const asker =
    (headers: Credentials): Ask =>
    (method, path, body) =>
      timon(headers, method, path, body);

  async function open(call: Call, start: Start): Promise<void> {
    const began = Date.now();
    try {
      const voice = await timonCalls(call.ask, time);
      const all = [...calls.values()];
      const before = all.slice(0, all.indexOf(call)).filter((one) => one.owner === call.owner);
      // This Timon asks the person before a call takes the place of another. One that was just
      // hung up must be over for it too, or it would stand in the way.
      if (voice.refusesSecond && !start.replace)
        await Promise.all(before.map((one) => over(one) && (one.line ? one.hungUp : one.opening)));
      else for (const one of before) end(one, voice.refusesSecond ? 'call_replaced' : null);
      if (over(call)) return;
      const { sdp: offer, mission, replace } = start;
      const sdp = await voice.open({ sdp: offer, mission, replace, ...opening(start, voice.facts) }, (line) =>
        hold(call, line),
      );
      if (over(call)) return;
      const openedMs = Date.now() - began;
      log.info(`[voice] call opened in ${openedMs} ms`);
      change(call, { state: 'live', sdp, openedMs, sdpRevision: call.revision + 1 });
    } catch (e) {
      // Only our own refusals say why.
      end(call, e instanceof CallError ? e.code : 'call_failed');
    } finally {
      await call.hungUp;
    }
  }

  function hold(call: Call, line: Line): void {
    call.line = line;
    if (over(call)) {
      hangUp(call, line);
      throw fail('call_not_found');
    }
    void follow(call, line);
  }

  /** Reads what the voice hands over. Reading is also what keeps the call alive in Timon. */
  async function follow(call: Call, line: Line): Promise<void> {
    let failures = 0;
    while (!over(call)) {
      let read;
      try {
        read = await line.read();
      } catch {
        if (++failures >= time.failures) return end(call, 'call_failed');
        await wait(time.retry);
        continue;
      }
      if (over(call)) return;
      failures = 0;
      for (const request of read.requests) {
        const at = Date.now();
        // One at a time: the next request may continue the conversation the first one opens.
        call.sending = call.sending.then(() => hand(call, line, request, at)).catch(() => {});
      }
      if (read.end !== undefined) return end(call, read.end);
      if (line.pause) await wait(line.pause);
    }
  }

  /** Gives the agent a spoken request, then lets Timon read its answer aloud. */
  async function hand(call: Call, line: Line, { id, text, cut }: SpokenRequest, at: number): Promise<void> {
    if (over(call)) return;
    const texts = PHONE_TEXTS[call.language].call;
    const asked = typeof text === 'string' ? text.trim() : '';
    if (!asked) return void (await line.say(texts.nothing, id));
    const words = wordsOf(asked);
    if (await heardTwice(call, words, at)) {
      log.info('[voice] the voice passed on the same request twice; the second is left out');
      return void (await line.ignore(id));
    }
    const body = { input: asked, voiceContext: 'This request was spoken in a voice call.' };
    const sentAt = Date.now();
    let sent: Answer | undefined;
    try {
      sent = call.mission
        ? // Whatever the path says, Timon takes the id of the conversation here.
          await call.ask('POST', `/api/agents/${encodeURIComponent(call.mission)}/send`, body)
        : await call.ask('POST', '/api/missions', {
            ...body,
            agent: call.agent,
            resume_session_id: null,
            idempotency_key: randomUUID(),
          });
    } catch {
      // No reply: treated below like an uncertain acknowledgment.
    }
    const mission = call.mission ?? sent?.json.mission_id;
    // Clearly refused, the agent does not have it: passed on again, it may go through.
    if (!(sent && sent.status >= 400 && sent.status < 500))
      call.given.push({ words, cut: typeof cut === 'string' ? wordsOf(cut) : words, at, mission });
    // Never sent again: an uncertain acknowledgment can hide a message that arrived.
    if (!sent || sent.status < 200 || sent.status >= 300 || typeof mission !== 'string') {
      log.warn(`[voice] a spoken request was refused (${sent?.status ?? 'no reply'})`);
      return void (await line.say(texts.refused, id));
    }
    change(call, { mission, asked, requests: call.requests + 1 });
    // Timon takes up to 20,000 characters, and finds the message by them.
    const request = { id, mission, text: asked.slice(0, 20_000), fallback: texts.silent, sentAt };
    // Without the id: if Timon did register it, its answer must still be read.
    if (!(await expected(call, line, request))) await line.say(texts.unread);
  }

  /** Unlike a message, naming the conversation twice is safe: Timon knows the request by its id. */
  async function expected(call: Call, line: Line, request: ExpectedAnswer): Promise<boolean> {
    for (let tries = 0; tries < 2 && !over(call); tries++) {
      if (tries) await wait(time.retry);
      try {
        const { status } = await line.expect(request);
        if (status < 500) return status < 300;
      } catch {
        // Lost on the way: asked again.
      }
    }
    return over(call);
  }

  /**
   * Whether these are the words of a request passed on a moment ago, that the agent is still
   * answering. Once it has answered, or later, the person did say them again.
   * Timon can complete a request with what was said before a pause. Passed on again, only its cut
   * comes back. Two cuts alone prove nothing: the same end can follow another beginning.
   */
  async function heardTwice(call: Call, words: string, at: number): Promise<boolean> {
    call.given = call.given.filter((one) => at - one.at < time.twice);
    const first = call.given.find((one) => one.words === words || one.cut === words);
    if (!first) return false;
    if (typeof first.mission !== 'string') return true;
    try {
      const path = `/api/missions/${encodeURIComponent(first.mission)}?view=status`;
      const { status, json } = await call.ask('GET', path);
      if (status !== 200) return true;
      const working = json.turn_active || json.turn_preparing || !json.turn_complete;
      return (json.status === 'running' || json.status === 'queued') && !!working;
    } catch {
      return true;
    }
  }

  function owned(owner: string, id: string): Call {
    const call = calls.get(id);
    if (!call || call.owner !== owner) throw fail('call_not_found', 404);
    return call;
  }
  const view = (call: Call, after: number) => ({
    id: call.id,
    revision: call.revision,
    state: call.state,
    error: call.error,
    mission: call.mission,
    asked: call.asked,
    requests: call.requests,
    ...(call.sdp && after < call.sdpRevision && { sdp: call.sdp, openedMs: call.openedMs }),
  });

  const sweep = setInterval(() => {
    for (const call of calls.values())
      if (!over(call) && !call.waiters.size && Date.now() - call.seen > time.idle) end(call);
  }, time.sweep);
  sweep.unref();

  return {
    /** Whether a call can start, or the code of what is missing on the computer. */
    async status(headers: Credentials) {
      const voice = await timonCalls(asker(headers), time);
      const reason = await voice.status();
      return { ready: reason === null, reason };
    },
    /** Answers at once: opening can take longer than the relay waits. The phone then reads. */
    start(owner: string, headers: Credentials, body: unknown) {
      const start = readStart(body);
      const call: Call = {
        id: randomUUID(),
        owner,
        ask: asker(headers),
        agent: start.agent,
        mission: start.mission,
        language: start.language,
        state: 'opening',
        revision: 0,
        waiters: new Set(),
        seen: Date.now(),
        sending: Promise.resolve(),
        given: [],
        error: null,
        asked: null,
        requests: 0,
        sdpRevision: 0,
      };
      calls.set(call.id, call);
      call.opening = open(call, start);
      return view(call, 0);
    },
    async read(owner: string, id: string, after: number) {
      const call = owned(owner, id);
      call.seen = Date.now();
      if (call.revision <= after && !over(call))
        await new Promise<void>((resolve) => {
          const done = () => {
            clearTimeout(timer);
            call.waiters.delete(done);
            resolve();
          };
          const timer = setTimeout(done, time.hold);
          call.waiters.add(done);
        });
      call.seen = Date.now();
      return view(call, after);
    },
    stop(owner: string, id: string) {
      end(owned(owner, id));
      return { ok: true };
    },
    close(): void {
      clearInterval(sweep);
      for (const call of calls.values()) end(call);
    },
  };
}

/** `/voice/calls*`: reserved for a signed-in person, with the identity of this very request. */
export function registerCalls(router: Router, ctx: Pick<Context, 'user' | 'caller'>, port: number, log?: Log) {
  const calls = createCalls({ timon: localTimon(port), log });
  const route = (
    method: 'get' | 'post',
    path: string,
    status: number,
    run: (owner: string, req: Request, headers: Credentials) => unknown,
  ) =>
    router[method](path, async (req: Request, res) => {
      res.setHeader('cache-control', 'no-store');
      const owner = ctx.user()?.id;
      if (!owner || ctx.caller()?.kind !== 'person') return res.status(403).json({ error: 'person_required' });
      try {
        const answer = await run(owner, req, credentials(req, false));
        res.status(status).json(answer);
      } catch (e) {
        const refused = e as { status?: number; code?: string; message?: string };
        res.status(refused.status || 502).json({ error: refused.code || refused.message || 'call_failed' });
      }
    });
  route('get', '/voice/calls/status', 200, (_owner, _req, headers) => calls.status(headers));
  route('post', '/voice/calls', 202, (owner, req, headers) => calls.start(owner, headers, req.body));
  route('get', '/voice/calls/:id', 200, (owner, req) => {
    const after = Number(req.query.after ?? -1);
    return calls.read(owner, String(req.params.id), Number.isInteger(after) ? after : -1);
  });
  route('post', '/voice/calls/:id/end', 200, (owner, req) => calls.stop(owner, String(req.params.id)));
  return calls;
}
