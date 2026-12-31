/**
 * Timon's routes for a voice call, one adapter per version, behind one interface (`Voice`, and
 * `Line` for a call in progress). Everything asked of Timon goes under the person's identity.
 */

type Json = Record<string, unknown>;
export type Answer = { status: number; json: Json };
/** One request to Timon. */
export type Ask = (method: string, path: string, body?: unknown) => Promise<Answer>;

/** `text`: all that was asked. `cut`: the part of it the voice service passed on. */
export type SpokenRequest = { id: string; text: unknown; cut: unknown };
/** A request the agent got: names the conversation whose answer Timon must read aloud. */
export type ExpectedAnswer = { id: string; mission: string; text: string; fallback: string; sentAt: number };

export interface Line {
  /** Milliseconds to leave between two reads. */
  pause: number;
  /** Spoken requests since the last read, and `end` once it is over (null: hung up). */
  read(): Promise<{ requests: SpokenRequest[]; end: string | null | undefined }>;
  /** Words of ours, said aloud. `id`: the request they answer. */
  say(text: string, id?: string): Promise<unknown>;
  expect(request: ExpectedAnswer): Promise<Answer>;
  /** A request left out on purpose. */
  ignore(id: string): Promise<unknown>;
  /** Hangs up. */
  close(): Promise<unknown>;
}

export type Opening = {
  sdp: string;
  instructions: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  mission: string | null;
  replace: boolean;
};

export interface Voice {
  /** Whether Timon asks the person before a call takes the place of another. */
  refusesSecond: boolean;
  /** What the voice is told about the agent. */
  facts(name: string): string;
  /** What is missing on the computer, or null. */
  status(): Promise<string | null>;
  /** The answer of the voice service; `hold` gets the line as soon as Timon has the call. */
  open(start: Opening, hold: (line: Line) => void): Promise<string>;
}

/** An error whose code the phone may read. */
export class CallError extends Error {
  constructor(
    readonly code: string,
    readonly status = 409,
  ) {
    super(code);
  }
}
export const fail = (code: string, status = 409): CallError => new CallError(code, status);

const fields = (value: unknown): Json => (value && typeof value === 'object' ? (value as Json) : {});

/** Only the codes the app has a text for: anything else could tell more than it should. */
function codeOf(json: Json, other = 'call_failed'): string {
  return typeof json.code === 'string' && /^gpt_live_[a-z_]{1,60}$/.test(json.code) ? json.code : other;
}
const known = (codes: ReadonlyMap<string, string>, key: unknown) =>
  typeof key === 'string' ? codes.get(key) : undefined;

const CODEX_STATES = new Map([
  ['cli_missing', 'gpt_live_codex_cli_missing'],
  ['cli_outdated', 'gpt_live_codex_cli_outdated'],
  ['no_account', 'gpt_live_codex_no_account'],
  ['signed_out', 'gpt_live_codex_signed_out'],
]);
const missing = ({ status, json }: Answer): string | null =>
  status === 200 && json.state === 'ready' ? null : (known(CODEX_STATES, json.state) ?? codeOf(json));

type News = { events: Json[]; gone?: Answer; ended?: unknown };

/** What happened since the last read. `gone`: Timon no longer answers for this call. */
function reader(ask: Ask, session: string): () => Promise<News> {
  let after = 0;
  return async () => {
    const reply = await ask('GET', `${session}/events?after=${after}`);
    const { status, json } = reply;
    if ([401, 403, 404].includes(status)) return { events: [], gone: reply };
    if (status !== 200) throw fail('call_failed');
    const events = Array.isArray(json.events) ? json.events.map(fields) : [];
    for (const { seq } of events) if (typeof seq === 'number') after = Math.max(after, seq);
    return { events, ended: json.ended ?? null };
  };
}

function requests(events: Json[]): SpokenRequest[] {
  return (
    events
      .filter((e) => e.type === 'delegation')
      // Timon 0.1.18 only has what the service passed on.
      .map(({ id, request, cut }) => ({ id: String(id), text: request, cut: typeof cut === 'string' ? cut : request }))
  );
}

/** How a session ended: undefined while it goes on, null when it was hung up. */
function sessionEnd(
  { gone, ended }: News,
  refusal: (answer: Answer) => string = ({ json }) => codeOf(json),
): string | null | undefined {
  if (gone) return refusal(gone);
  if (!ended) return undefined;
  const { error } = fields(ended);
  return error ? codeOf(fields(error)) : null;
}

/** Timon 0.1.18: one set of routes holds the call, the voice and the answers. */
function codexCalls(ask: Ask): Voice {
  const codex = '/api/gpt-live/codex';
  return {
    // A new call silently ends the previous one.
    refusesSecond: false,
    facts: (name) => (name ? ` The agent of this conversation is called ${name}.` : ''),
    async status() {
      const { status, json } = await ask('GET', '/api/gpt-live/status');
      if (status === 404) return 'timon_unsupported';
      if (status !== 200) return 'call_failed';
      if (json.enabled !== true) return 'gpt_live_disabled';
      return missing(await ask('GET', `${codex}/status`));
    },
    async open({ sdp, instructions, history }, hold) {
      const { status, json } = await ask('POST', `${codex}/calls`, { sdp, instructions, history });
      if (status !== 201 || typeof json.callId !== 'string' || typeof json.sdp !== 'string')
        throw fail(status === 404 ? 'timon_unsupported' : codeOf(json));
      const call = `${codex}/calls/${json.callId}`;
      const news = reader(ask, call);
      hold({
        // Timon holds the answer until something happens.
        pause: 0,
        async read() {
          const read = await news();
          return { requests: requests(read.events), end: sessionEnd(read) };
        },
        say: (text, id) => ask('POST', `${call}/speech`, { text, kind: 'answer', ...(id && { delegationId: id }) }),
        expect: ({ id, mission, text, fallback }) =>
          ask('POST', `${call}/delegations`, { delegationId: id, missionId: mission, request: text, fallback }),
        // A note only informs this voice: nothing is said aloud.
        ignore: () =>
          ask('POST', `${call}/speech`, {
            text: 'The last request is the one already being handled, passed on twice. Its answer will come once.',
            kind: 'note',
          }),
        close: () => ask('DELETE', call),
      });
      return json.sdp;
    },
  };
}

const CALL_ENDS = new Map<unknown, string | null>([
  ['hung-up', null],
  ['replaced', 'call_replaced'],
  ['expired', 'gpt_live_codex_expired'],
  ['stopped', 'gpt_live_codex_stopped'],
]);
const CALL_REFUSALS = new Map([
  ['call_in_progress', 'call_in_progress'],
  ['mission_not_found', 'mission_not_found'],
  ['call_not_found', 'gpt_live_codex_call_not_found'],
]);

/** Timon after 0.1.18: the `call` plugin keeps the call and the answers, `gpt-live` is its voice. */
function engineCalls(ask: Ask, time: { poll: number; beat: number }): Voice {
  const engine = '/api/plugins/gpt-live';
  // Any other 404 comes from a route without its plugin. Each of the two can be turned off alone.
  const unknown = (status: number) => (status === 404 ? 'voice_plugin_off' : 'call_failed');
  const refusal = ({ status, json }: Answer) => known(CALL_REFUSALS, json.code) ?? unknown(status);
  const voiceRefusal = ({ status, json }: Answer) => codeOf(json, unknown(status));
  return {
    // The person agrees first (`replace`).
    refusesSecond: true,
    // The voice speaks as the agent here, and looks for its name on this line.
    facts: (name) => (name ? `\nFacts about this mission:\n- Agent: ${name}\nYour name is ${name}.\n` : ''),
    async status() {
      const reply = await ask('GET', `${engine}/status`);
      if (reply.status === 404) return 'voice_plugin_off';
      if (reply.status === 200 && reply.json.enabled !== true) return 'gpt_live_disabled';
      return missing(reply);
    },
    async open({ sdp, instructions, history, mission, replace }, hold) {
      const begun = await ask('POST', '/api/call', {
        engine: { pluginId: 'gpt-live', engineId: 'gpt-live' },
        ...(mission && { missionId: mission }),
        ...(replace && { replace }),
      });
      if (begun.status !== 201 || typeof begun.json.callId !== 'string') throw fail(refusal(begun));
      const call = `/api/call/${begun.json.callId}`;
      const session = `${engine}/calls/${begun.json.callId}`;
      const callNews = reader(ask, call);
      const sessionNews = reader(ask, session);
      const unsaid: { text: string; kind: unknown }[] = [];
      let saying: Promise<unknown> = Promise.resolve();
      let open = false;
      let next = 0;

      const say = (text: string, kind: unknown) => ask('POST', `${session}/say`, { text: text.slice(0, 4_000), kind });
      /** Reads the call itself, which is also its heartbeat. Undefined while it goes on. */
      async function callEnd(): Promise<string | null | undefined> {
        const { events, gone, ended } = await callNews();
        next = Date.now() + time.beat;
        // Timon says an answer by itself and tells how it went: only what it could not say is ours.
        // The rest has no place on the phone. News of jobs must stay there: taking it would make
        // Timon believe it was told, and cut it from what the agent writes about it.
        for (const { type, said, utterance } of events) {
          const { text, kind } = fields(utterance);
          if (type === 'utterance' && said === false && typeof text === 'string' && text) unsaid.push({ text, kind });
        }
        if (gone) return refusal(gone);
        if (!ended) return undefined;
        const why = CALL_ENDS.get(ended);
        return why === undefined ? 'call_failed' : why;
      }

      hold({
        // Timon's own page is told when to read. From here, asking often is what keeps the voice lively.
        pause: time.poll,
        async read() {
          const read: News = open ? await sessionNews() : { events: [] };
          const heard = requests(read.events);
          let end = sessionEnd(read, voiceRefusal);
          if (end !== undefined || Date.now() >= next) {
            try {
              const why = await callEnd();
              // Closing a call also closes its session, without a reason: the call has it.
              if (why !== undefined && !fields(read.ended).error) end = why;
            } catch (e) {
              // What was just heard is not lost for it: the call is read again next time.
              if (end === undefined && !heard.length) throw e;
            }
          }
          if (open && end === undefined)
            for (const { text, kind } of unsaid.splice(0)) saying = saying.then(() => say(text, kind)).catch(() => {});
          return { requests: heard, end };
        },
        say: (text) => say(text, 'notice'),
        expect: ({ id, mission: missionId, text, fallback, sentAt }) =>
          ask('POST', `${call}/requests`, {
            requestId: id,
            missionId,
            text,
            fallback,
            askedMsAgo: Math.min(Math.max(Date.now() - sentAt, 0), 3_600_000),
          }),
        // Nothing waits for it: Timon only answers the requests it was given, and this voice says
        // aloud all it is told. Naming it too could have the same answer read twice.
        ignore: async () => {},
        close: () => ask('DELETE', call),
      });
      const opened = await ask('POST', session, { sdp, instructions, history });
      if (opened.status !== 201 || typeof opened.json.sdp !== 'string') {
        // Taken over while it opened: the call knows it, the session only knows it was cut.
        const why = await callEnd().catch(() => undefined);
        throw fail(why ?? voiceRefusal(opened));
      }
      open = true;
      return opened.json.sdp;
    },
  };
}

/**
 * The adapter for the Timon that answers. Asked for each call: a plugin can be turned off or
 * updated meanwhile. `module_unavailable`: the route exists, its plugin does not run.
 */
export async function timonCalls(ask: Ask, time: { poll: number; beat: number }): Promise<Voice> {
  const { status, json } = await ask('GET', '/api/call/status');
  return status === 404 && json.code !== 'module_unavailable' ? codexCalls(ask) : engineCalls(ask, time);
}
