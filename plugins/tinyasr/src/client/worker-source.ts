/**
 * The worker that runs the recognizer, as text: a Blob URL starts it, so the
 * package serves no script of its own (the same way the app's audio worklet
 * does). Written by Timon against the C API of `include/tinyasr.h` at the
 * pinned revision; nothing of the upstream demo page is in it.
 *
 * The WebAssembly module is upstream's binary, so it gets the one import it
 * declares, a clock. A module that asks for anything else is refused before it
 * runs: it has then no way to reach the page, the network or the disk.
 *
 * One worker per language, one dictation at a time. Messages in:
 * `load`, `start`, `feed`, `stop`, `cancel`; out: `loaded`, `started`,
 * `events` (one per `feed`), `finished`, `failed`.
 */

/** `tinyasr_version()` of the pinned revision. */
const API_VERSION = 10;

export const WORKER_SOURCE = `
'use strict';
let api = null;
let models = 0;
let session = 0;
const decoder = new TextDecoder();
const encoder = new TextEncoder();

// The memory grows, which detaches every earlier view of it: a fresh one each time.
const memory = () => new Uint8Array(api.memory.buffer);

function alloc(size) {
  const at = api.tinyasr_alloc(size) >>> 0;
  if (at === 0) throw new Error('out of memory');
  return at;
}

/** Copies bytes in for the time of one call. */
function lend(bytes, call) {
  const at = alloc(bytes.length);
  try {
    memory().set(bytes, at);
    return call(at, bytes.length);
  } finally {
    api.tinyasr_dealloc(at, bytes.length);
  }
}

function text(at) {
  const start = at >>> 0;
  if (start === 0) return '';
  const bytes = memory();
  let end = start;
  while (end < bytes.length && bytes[end] !== 0) end += 1;
  return decoder.decode(bytes.subarray(start, end));
}

/** A call that returns an object, or 0 with the reason in a buffer. */
function create(call) {
  const size = 512;
  return lend(new Uint8Array(size), (reason) => {
    const made = call(reason, size) >>> 0;
    if (made === 0) throw new Error(text(reason) || 'the recognizer refused');
    return made;
  });
}

async function gunzip(buffer) {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function load({ engine, vad, model }) {
  const compiled = await WebAssembly.compile(engine);
  const wanted = WebAssembly.Module.imports(compiled);
  if (wanted.length !== 1 || wanted[0].module !== 'env' || wanted[0].name !== 'now' || wanted[0].kind !== 'function') {
    throw new Error('unexpected imports');
  }
  const instance = await WebAssembly.instantiate(compiled, { env: { now: () => performance.now() / 1000 } });
  api = instance.exports;
  if (api.tinyasr_version() !== ${API_VERSION}) throw new Error('unexpected version');
  const [asrBytes, vadBytes] = await Promise.all([gunzip(model), gunzip(vad)]);
  models = lend(asrBytes, (asr, asrSize) => lend(vadBytes, (det, detSize) => (
    create((reason, size) => api.tinyasr_load(asr, asrSize, det, detSize, reason, size))
  )));
}

function free() {
  if (session !== 0) api.tinyasr_session_free(session);
  session = 0;
}

const events = (at) => JSON.parse(text(at) || '[]');

async function handle(message) {
  switch (message.type) {
    case 'load':
      await load(message);
      postMessage({ type: 'loaded' });
      return;
    case 'start':
      free();
      session = lend(encoder.encode(message.language + '\\0'), (language) => (
        // Greedy (1): what upstream uses in a browser, where the wider search costs more than it brings.
        create((reason, size) => api.tinyasr_session_new(models, language, api.tinyasr_clock(), 1, 0, reason, size))
      ));
      postMessage({ type: 'started', id: message.id });
      return;
    case 'feed': {
      const { pcm } = message;
      const heard = session === 0 ? [] : lend(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), (at) => (
        events(api.tinyasr_session_push(session, at, pcm.length))
      ));
      postMessage({ type: 'events', id: message.id, events: heard });
      return;
    }
    case 'stop': {
      const last = session === 0 ? [] : events(api.tinyasr_session_finish(session));
      free();
      postMessage({ type: 'finished', id: message.id, events: last });
      return;
    }
    case 'cancel':
      free();
      return;
  }
}

// In order, whatever a load awaits; after a failure the page drops this worker.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(() => handle(data)).catch((error) => {
    postMessage({ type: 'failed', message: String(error && error.message || error).slice(0, 300) });
  });
};
`;
