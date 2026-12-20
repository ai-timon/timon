import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  FRENCH_KWS, GIGASPEECH_KWS, KEYWORDS_FILE, WAKE_FOLDER, WAKE_MODELS, WakeModelStore, wakeFileUrl, wakeModelFor, wakeModelProblem, type WakeModel,
} from './speech-wake.js';
import { wakeLanguageSchema } from './speech-wake-ipc.js';
import { createWakeHandler, HEARD_COOLDOWN_MS, type Spotter, type WakeOutput } from './speech-wake-session.js';
import { spotterConfig } from './speech-wake-sherpa.js';
import { WakeController, WakeOwners, wakeInit, type WakeEvent, type WakePort, type WakeStore } from './speech-wake-ipc.js';
import type { WakeInput } from './speech-wake-session.js';

const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** A small model whose files are generated here, served by a fake fetch. */
function fakeModel(): { model: WakeModel; bodies: Map<string, Uint8Array> } {
  const bodies = new Map<string, Uint8Array>();
  const files = (['encoder', 'decoder', 'joiner', 'tokens'] as const).map((role) => {
    const path = role === 'tokens' ? 'tokens.txt' : `${role}.onnx`;
    const bytes = new TextEncoder().encode(`${role} bytes`);
    bodies.set(path, bytes);
    return { role, path, sizeBytes: bytes.byteLength, sha256: sha(bytes) };
  });
  return { model: { ...GIGASPEECH_KWS, id: 'kws-test', files }, bodies };
}

function serve(bodies: Map<string, Uint8Array>, tamper?: (path: string, bytes: Uint8Array) => Uint8Array) {
  const urls: string[] = [];
  const fetch = async (url: string): Promise<Response> => {
    urls.push(url);
    const path = decodeURIComponent(url.split('/').at(-1) ?? '');
    const bytes = bodies.get(path);
    if (!bytes) return new Response('missing', { status: 404 });
    return new Response(tamper ? tamper(path, bytes) : bytes, { status: 200 });
  };
  return { fetch, urls };
}

async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'timon-wake-'));
}

test('the person\'s language picks the wake model; any other language gets the fallback', () => {
  assert.equal(wakeModelFor('fr-FR').id, FRENCH_KWS.id);
  assert.equal(wakeModelFor('FR').id, FRENCH_KWS.id);
  assert.equal(wakeModelFor('en-US').id, GIGASPEECH_KWS.id);
  assert.equal(wakeModelFor('de').id, GIGASPEECH_KWS.id);
  assert.equal(wakeModelFor('auto').id, GIGASPEECH_KWS.id);
  assert.equal(wakeModelFor(null).id, GIGASPEECH_KWS.id);
});

test('every wake model is pinned and valid, with a distinct id', () => {
  for (const model of WAKE_MODELS) assert.equal(wakeModelProblem(model), null, model.id);
  assert.equal(new Set(WAKE_MODELS.map((m) => m.id)).size, WAKE_MODELS.length);
  // The French model's int8 files crash the shipped addon: only its full-precision ones.
  assert.ok(FRENCH_KWS.files.every((file) => !file.path.includes('int8')));
});

test('the built-in wake model is pinned and valid', () => {
  assert.equal(wakeModelProblem(GIGASPEECH_KWS), null);
  assert.match(GIGASPEECH_KWS.revision, /^[0-9a-f]{40}$/);
  const url = wakeFileUrl(GIGASPEECH_KWS, GIGASPEECH_KWS.files[0]!);
  assert.ok(url.startsWith(`https://huggingface.co/${GIGASPEECH_KWS.repository}/resolve/${GIGASPEECH_KWS.revision}/`));
});

test('an entry with a path, a keyword or a threshold out of bounds is refused', () => {
  const bad = (patch: Partial<WakeModel>): string | null => wakeModelProblem({ ...GIGASPEECH_KWS, ...patch });
  assert.notEqual(bad({ files: [{ ...GIGASPEECH_KWS.files[0]!, path: '../x.onnx' }, ...GIGASPEECH_KWS.files.slice(1)] }), null);
  assert.notEqual(bad({ keywords: ['▁T IM ON'] }), null);
  assert.notEqual(bad({ keywords: ['▁T IM ON @TIMON\n▁X @X'] }), null);
  assert.notEqual(bad({ threshold: 1.5 }), null);
  assert.notEqual(bad({ revision: 'main' }), null);
});

test('a download writes the files, the keywords and a marker, then the model is ready', async () => {
  const dir = await tempDir();
  try {
    const { model, bodies } = fakeModel();
    const { fetch, urls } = serve(bodies);
    const states: string[] = [];
    const store = new WakeModelStore({ modelsDir: async () => dir, fetch, model });
    store.onState((state) => states.push(state.status));
    assert.equal((await store.state()).status, 'absent');
    const done = await store.download();
    assert.equal(done.status, 'ready');
    assert.equal(urls.length, 4);
    assert.ok(states.includes('downloading') && states.at(-1) === 'ready');
    const ready = await store.ready();
    assert.ok(ready);
    assert.equal(ready.dir, join(dir, WAKE_FOLDER, model.id));
    assert.equal(await readFile(join(ready.dir, KEYWORDS_FILE), 'utf8'), `${model.keywords.join('\n')}\n`);
    // No staging folder is left behind.
    assert.deepEqual((await readdir(join(dir, WAKE_FOLDER))).sort(), [model.id]);
    // A second download fetches nothing.
    await store.download();
    assert.equal(urls.length, 4);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a file whose bytes differ from the pinned hash is refused, and nothing is installed', async () => {
  const dir = await tempDir();
  try {
    const { model, bodies } = fakeModel();
    const { fetch } = serve(bodies, (path, bytes) => (path === 'joiner.onnx' ? bytes.map((b) => b ^ 1) : bytes));
    const store = new WakeModelStore({ modelsDir: async () => dir, fetch, model, log: () => undefined });
    const state = await store.download();
    assert.equal(state.status, 'error');
    assert.equal(state.error, 'integrity');
    assert.equal(await store.ready(), null);
    assert.deepEqual(await readdir(join(dir, WAKE_FOLDER)), []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a server sending more bytes than pinned is cut off', async () => {
  const dir = await tempDir();
  try {
    const { model, bodies } = fakeModel();
    const { fetch } = serve(bodies, (_path, bytes) => new Uint8Array([...bytes, ...bytes]));
    const store = new WakeModelStore({ modelsDir: async () => dir, fetch, model, log: () => undefined });
    assert.equal((await store.download()).error, 'integrity');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a marker of another revision does not make the model ready', async () => {
  const dir = await tempDir();
  try {
    const { model, bodies } = fakeModel();
    const { fetch } = serve(bodies);
    await new WakeModelStore({ modelsDir: async () => dir, fetch, model }).download();
    const newer = new WakeModelStore({ modelsDir: async () => dir, fetch, model: { ...model, revision: 'f'.repeat(40) } });
    assert.equal(await newer.ready(), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// ── The worker loop ──────────────────────────────────────────────────────────

const init = (): WakeInput => wakeInit(GIGASPEECH_KWS, 'C:/models/_wake/x', 'C:/addon');

function fakeSpotter(heardOn: (samples: Float32Array) => boolean): Spotter & { resets: number } {
  const spotter = { resets: 0, accept: heardOn, reset() { spotter.resets += 1; } };
  return spotter;
}

test('the worker reports the name once per listening, and only for the current one', () => {
  const out: WakeOutput[] = [];
  let clock = 0;
  const spotter = fakeSpotter((samples) => samples[0] === 0.5);
  const handle = createWakeHandler({ makeSpotter: () => spotter, send: (m) => out.push(m), now: () => clock });
  handle(init());
  assert.deepEqual(out, [{ type: 'ready' }]);
  const a = randomUUID();
  const b = randomUUID();
  handle({ type: 'listen', listenId: a });
  handle({ type: 'feed', listenId: a, samples: new Float32Array([0.5, 0]) });
  // The same "Timon" decoded twice in a row is one call.
  handle({ type: 'feed', listenId: a, samples: new Float32Array([0.5, 0]) });
  // Audio of an older listening is dropped.
  handle({ type: 'listen', listenId: b });
  handle({ type: 'feed', listenId: a, samples: new Float32Array([0.5, 0]) });
  clock += HEARD_COOLDOWN_MS;
  handle({ type: 'feed', listenId: b, samples: new Float32Array([0.5, 0]) });
  assert.deepEqual(out.slice(1), [{ type: 'heard', listenId: a }, { type: 'heard', listenId: b }]);
  assert.equal(spotter.resets, 2);
});

test('the worker refuses malformed input and reports a spotter that fails to load', () => {
  const out: WakeOutput[] = [];
  const handle = createWakeHandler({ makeSpotter: () => { throw new Error('bad model'); }, send: (m) => out.push(m) });
  handle({ ...init(), files: { encoder: '../e.onnx', decoder: 'd', joiner: 'j', tokens: 't', keywords: 'k' } });
  handle({ type: 'feed', listenId: 'not-a-uuid', samples: new Float32Array(1) });
  assert.deepEqual(out, []);
  handle(init());
  assert.equal(out[0]?.type, 'init-failed');
});

test('the spotter config names only files of the model folder', () => {
  const config = spotterConfig(init() as Extract<WakeInput, { type: 'init' }>) as { keywordsFile: string; keywordsThreshold: number; modelConfig: { tokens: string } };
  assert.ok(config.keywordsFile.endsWith(KEYWORDS_FILE));
  assert.ok(config.modelConfig.tokens.includes('_wake'));
  assert.equal(config.keywordsThreshold, GIGASPEECH_KWS.threshold);
});

// ── The controller ───────────────────────────────────────────────────────────

class FakePort implements WakePort {
  sent: WakeInput[] = [];
  killed = false;
  private messages: Array<(message: unknown) => void> = [];
  private exits: Array<(code: number) => void> = [];
  constructor(private readonly answer: 'ready' | 'init-failed' | 'none' = 'ready') {}
  postMessage(message: WakeInput): void {
    this.sent.push(message);
    if (message.type === 'init' && this.answer !== 'none') queueMicrotask(() => this.say({ type: this.answer, ...(this.answer === 'init-failed' ? { message: 'x' } : {}) }));
  }
  on(event: 'message' | 'exit', listener: ((message: unknown) => void) | ((code: number) => void)): this {
    if (event === 'message') this.messages.push(listener as (message: unknown) => void);
    else this.exits.push(listener as (code: number) => void);
    return this;
  }
  /** Like Electron's: a killed process still sends its `exit`, a little later. */
  kill(): boolean { this.killed = true; setTimeout(() => this.exit(1), 0); return true; }
  say(message: unknown): void { for (const l of this.messages) l(message); }
  exit(code: number): void { for (const l of this.exits) l(code); }
}

function controller(opts: { ready?: boolean; port?: FakePort; available?: boolean } = {}) {
  const events: WakeEvent[] = [];
  const ports: FakePort[] = [];
  const store: WakeStore = {
    model: GIGASPEECH_KWS,
    state: async () => ({ modelId: GIGASPEECH_KWS.id, status: opts.ready === false ? 'absent' : 'ready', receivedBytes: 0, totalBytes: 1, error: null }),
    ready: async () => (opts.ready === false ? null : { dir: 'C:/m/_wake/kws', model: GIGASPEECH_KWS }),
    download: async () => { throw new Error('not used'); },
  };
  const c = new WakeController({
    storeFor: () => store,
    spawn: () => { const port = opts.port ?? new FakePort(); ports.push(port); return port; },
    availability: () => (opts.available === false ? 'not-installed' : 'available'),
    addonDir: () => 'C:/addon',
    emit: (event) => events.push(event),
    idleMs: 10,
    log: () => undefined,
  });
  return { c, events, ports };
}

test('a listening starts the detector once, forwards audio, and reports the name', async () => {
  const { c, events, ports } = controller();
  const first = await c.start();
  assert.ok(first.ok);
  const second = await c.start();
  assert.ok(second.ok);
  assert.equal(ports.length, 1);
  // The first listening was replaced: its audio and its detections are dropped.
  assert.equal(c.feed(first.listenId, new Float32Array(1)), false);
  assert.equal(c.feed(second.listenId, new Float32Array(1)), true);
  ports[0]!.say({ type: 'heard', listenId: first.listenId });
  ports[0]!.say({ type: 'heard', listenId: second.listenId });
  assert.deepEqual(events, [{ type: 'ended', listenId: first.listenId }, { type: 'heard', listenId: second.listenId }]);
  c.dispose();
  assert.equal(ports[0]!.killed, true);
});

test('without the model or the engine, a listening is refused without a process', async () => {
  const missing = controller({ ready: false });
  assert.deepEqual(await missing.c.start(), { ok: false, code: 'model-missing', message: 'Download the wake-word detector first.' });
  const engine = controller({ available: false });
  assert.equal((await engine.c.start()).ok, false);
  assert.equal(missing.ports.length + engine.ports.length, 0);
});

test('a detector that fails to load or crashes ends the listening, and the next one starts a new process', async () => {
  const failing = controller({ port: new FakePort('init-failed') });
  const result = await failing.c.start();
  assert.equal(result.ok, false);

  const { c, events, ports } = controller();
  const started = await c.start();
  assert.ok(started.ok);
  ports[0]!.exit(3221226505);
  assert.deepEqual(events, [{ type: 'ended', listenId: started.listenId }]);
  assert.equal(c.feed(started.listenId, new Float32Array(1)), false);
  assert.ok((await c.start()).ok);
  assert.equal(ports.length, 2);
  c.dispose();
});

test('the page may name a language, never a path or anything else', () => {
  assert.equal(wakeLanguageSchema.parse(undefined), undefined);
  assert.equal(wakeLanguageSchema.parse({ language: 'fr-FR' })?.language, 'fr-FR');
  assert.throws(() => wakeLanguageSchema.parse({ language: '../fr' }));
  assert.throws(() => wakeLanguageSchema.parse({ language: 'fr', modelDir: 'C:/x' }));
});

test('a listening in another language\'s model replaces the running process', async () => {
  const ports: FakePort[] = [];
  const store = (dir: string): WakeStore => ({
    model: GIGASPEECH_KWS,
    state: async () => ({ modelId: dir, status: 'ready', receivedBytes: 0, totalBytes: 1, error: null }),
    ready: async () => ({ dir, model: GIGASPEECH_KWS }),
    download: async () => { throw new Error('not used'); },
  });
  const c = new WakeController({
    storeFor: (language) => store(language === 'fr' ? 'C:/m/_wake/fr' : 'C:/m/_wake/en'),
    spawn: () => { const port = new FakePort(); ports.push(port); return port; },
    availability: () => 'available',
    addonDir: () => 'C:/addon',
    emit: () => undefined,
    log: () => undefined,
  });
  assert.ok((await c.start('fr')).ok);
  assert.ok((await c.start('fr')).ok);
  assert.equal(ports.length, 1);
  assert.ok((await c.start('en')).ok);
  assert.equal(ports.length, 2);
  assert.equal(ports[0]!.killed, true);
  c.dispose();
});

test('the old process exiting late after a language switch leaves the new listening alone', async () => {
  const events: WakeEvent[] = [];
  const ports: FakePort[] = [];
  const store = (dir: string): WakeStore => ({
    model: GIGASPEECH_KWS,
    state: async () => ({ modelId: dir, status: 'ready', receivedBytes: 0, totalBytes: 1, error: null }),
    ready: async () => ({ dir, model: GIGASPEECH_KWS }),
    download: async () => { throw new Error('not used'); },
  });
  const c = new WakeController({
    storeFor: (language) => store(language === 'fr' ? 'C:/m/_wake/fr' : 'C:/m/_wake/en'),
    spawn: () => { const port = new FakePort(); ports.push(port); return port; },
    availability: () => 'available',
    addonDir: () => 'C:/addon',
    emit: (event) => events.push(event),
    log: () => undefined,
  });
  const a = await c.start('fr');
  assert.ok(a.ok);
  const b = await c.start('en');
  assert.ok(b.ok);
  ports[0]!.exit(1);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(c.feed(b.listenId, new Float32Array(8)), true);
  assert.deepEqual(events.filter((e) => e.type === 'ended' && e.listenId === b.listenId), []);
  c.dispose();
});

test('a language switch whose new detector fails to start ends the listening it replaced', async () => {
  const events: WakeEvent[] = [];
  const store = (dir: string): WakeStore => ({
    model: GIGASPEECH_KWS,
    state: async () => ({ modelId: dir, status: 'ready', receivedBytes: 0, totalBytes: 1, error: null }),
    ready: async () => ({ dir, model: GIGASPEECH_KWS }),
    download: async () => { throw new Error('not used'); },
  });
  const c = new WakeController({
    storeFor: (language) => store(language === 'fr' ? 'C:/m/_wake/fr' : 'C:/m/_wake/en'),
    spawn: (init) => new FakePort(init.modelDir.endsWith('en') ? 'init-failed' : 'ready'),
    availability: () => 'available',
    addonDir: () => 'C:/addon',
    emit: (event) => events.push(event),
    log: () => undefined,
  });
  const a = await c.start('fr');
  assert.ok(a.ok);
  assert.equal((await c.start('en')).ok, false);
  assert.deepEqual(events, [{ type: 'ended', listenId: a.listenId }]);
  assert.equal((await c.state('en')).listening, false);
  c.dispose();
});

test('a listening replaced by another window is told it ended, in that window', async () => {
  const { c, events } = controller();
  const a = await c.start();
  assert.ok(a.ok);
  const b = await c.start();
  assert.ok(b.ok);
  assert.deepEqual(events, [{ type: 'ended', listenId: a.listenId }]);
  // Each listening's events go to its own window; the model's state to the last one that asked.
  const owners = new WakeOwners<string>();
  owners.opened(a.listenId, 'one');
  owners.opened(b.listenId, 'two');
  assert.equal(owners.route({ type: 'ended', listenId: a.listenId }, 'two'), 'one');
  assert.equal(owners.route({ type: 'ended', listenId: a.listenId }, 'two'), null);
  assert.equal(owners.route({ type: 'heard', listenId: b.listenId }, null), 'two');
  owners.closed(b.listenId);
  assert.equal(owners.route({ type: 'heard', listenId: b.listenId }, 'two'), null);
  assert.equal(owners.route({ type: 'model-state', state: { modelId: 'x', status: 'absent', receivedBytes: 0, totalBytes: 1, error: null } }, 'two'), 'two');
  c.dispose();
});

test('a models folder that cannot be prepared is an io error, with no raw message', async () => {
  const { model } = fakeModel();
  const lines: string[] = [];
  const store = new WakeModelStore({ modelsDir: async () => { throw new Error('EACCES C:/Users/someone/private'); }, fetch: async () => new Response(''), model, log: (line) => lines.push(line) });
  const state = await store.download();
  assert.equal(state.status, 'error');
  assert.equal(state.error, 'io');
  assert.ok(lines.every((line) => !line.includes('someone')));
});

test('a stopped listening ends the process after the idle delay', async () => {
  const { c, ports } = controller();
  const started = await c.start();
  assert.ok(started.ok);
  c.stop(started.listenId);
  assert.equal(ports[0]!.sent.at(-1)?.type, 'end');
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(ports[0]!.killed, true);
});
