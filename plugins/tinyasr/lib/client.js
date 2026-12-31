// src/client.tsx
import { installPackageStyles, scopedToPackage } from "@timon/system";

// timon:styles
var styles_default = ":where([data-timon-in-tinyasr]) .mt-0\\.5, :where([data-timon-in-tinyasr]).mt-0\\.5 {\nmargin-top: 0.125rem\n}\n:where([data-timon-in-tinyasr]) .flex, :where([data-timon-in-tinyasr]).flex {\ndisplay: flex\n}\n:where([data-timon-in-tinyasr]) .h-1\\.5, :where([data-timon-in-tinyasr]).h-1\\.5 {\nheight: 0.375rem\n}\n:where([data-timon-in-tinyasr]) .h-7, :where([data-timon-in-tinyasr]).h-7 {\nheight: 1.75rem\n}\n:where([data-timon-in-tinyasr]) .h-full, :where([data-timon-in-tinyasr]).h-full {\nheight: 100%\n}\n:where([data-timon-in-tinyasr]) .w-40, :where([data-timon-in-tinyasr]).w-40 {\nwidth: 10rem\n}\n:where([data-timon-in-tinyasr]) .min-w-0, :where([data-timon-in-tinyasr]).min-w-0 {\nmin-width: 0px\n}\n:where([data-timon-in-tinyasr]) .max-w-\\[60\\%\\], :where([data-timon-in-tinyasr]).max-w-\\[60\\%\\] {\nmax-width: 60%\n}\n:where([data-timon-in-tinyasr]) .shrink-0, :where([data-timon-in-tinyasr]).shrink-0 {\nflex-shrink: 0\n}\n:where([data-timon-in-tinyasr]) .items-center, :where([data-timon-in-tinyasr]).items-center {\nalign-items: center\n}\n:where([data-timon-in-tinyasr]) .justify-between, :where([data-timon-in-tinyasr]).justify-between {\njustify-content: space-between\n}\n:where([data-timon-in-tinyasr]) .gap-3, :where([data-timon-in-tinyasr]).gap-3 {\ngap: 0.75rem\n}\n:where([data-timon-in-tinyasr]) :is(.space-y-2 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-tinyasr]):is(.space-y-2 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(0.5rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(0.5rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-tinyasr]) :is(.space-y-4 > :not([hidden]) ~ :not([hidden])), :where([data-timon-in-tinyasr]):is(.space-y-4 > :not([hidden]) ~ :not([hidden])) {\n--tw-space-y-reverse: 0;\nmargin-top: calc(1rem * calc(1 - var(--tw-space-y-reverse)));\nmargin-bottom: calc(1rem * var(--tw-space-y-reverse))\n}\n:where([data-timon-in-tinyasr]) .overflow-hidden, :where([data-timon-in-tinyasr]).overflow-hidden {\noverflow: hidden\n}\n:where([data-timon-in-tinyasr]) .break-words, :where([data-timon-in-tinyasr]).break-words {\noverflow-wrap: break-word\n}\n:where([data-timon-in-tinyasr]) .rounded-full, :where([data-timon-in-tinyasr]).rounded-full {\nborder-radius: 9999px\n}\n:where([data-timon-in-tinyasr]) .bg-muted, :where([data-timon-in-tinyasr]).bg-muted {\nbackground-color: hsl(var(--muted))\n}\n:where([data-timon-in-tinyasr]) .bg-primary, :where([data-timon-in-tinyasr]).bg-primary {\nbackground-color: hsl(var(--primary))\n}\n:where([data-timon-in-tinyasr]) .text-\\[12px\\], :where([data-timon-in-tinyasr]).text-\\[12px\\] {\nfont-size: 12px\n}\n:where([data-timon-in-tinyasr]) .text-\\[13px\\], :where([data-timon-in-tinyasr]).text-\\[13px\\] {\nfont-size: 13px\n}\n:where([data-timon-in-tinyasr]) .text-xs, :where([data-timon-in-tinyasr]).text-xs {\nfont-size: 0.75rem;\nline-height: 1rem\n}\n:where([data-timon-in-tinyasr]) .font-medium, :where([data-timon-in-tinyasr]).font-medium {\nfont-weight: 500\n}\n:where([data-timon-in-tinyasr]) .tabular-nums, :where([data-timon-in-tinyasr]).tabular-nums {\n--tw-numeric-spacing: tabular-nums;\nfont-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)\n}\n:where([data-timon-in-tinyasr]) .leading-snug, :where([data-timon-in-tinyasr]).leading-snug {\nline-height: 1.375\n}\n:where([data-timon-in-tinyasr]) .text-destructive, :where([data-timon-in-tinyasr]).text-destructive {\ncolor: hsl(var(--destructive))\n}\n:where([data-timon-in-tinyasr]) .text-muted-foreground, :where([data-timon-in-tinyasr]).text-muted-foreground {\ncolor: hsl(var(--muted-foreground))\n}\n:where([data-timon-in-tinyasr]) .underline-offset-2, :where([data-timon-in-tinyasr]).underline-offset-2 {\ntext-underline-offset: 2px\n}\n:where([data-timon-in-tinyasr]) .outline, :where([data-timon-in-tinyasr]).outline {\noutline-style: solid\n}\n:where([data-timon-in-tinyasr]) .filter, :where([data-timon-in-tinyasr]).filter {\nfilter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)\n}\n:where([data-timon-in-tinyasr]) .transition-\\[width\\], :where([data-timon-in-tinyasr]).transition-\\[width\\] {\ntransition-property: width;\ntransition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);\ntransition-duration: 150ms\n}\n@keyframes enter {\nfrom {\nopacity: var(--tw-enter-opacity, 1);\ntransform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0) scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1)) rotate(var(--tw-enter-rotate, 0))\n}\n}\n@keyframes exit {\nto {\nopacity: var(--tw-exit-opacity, 1);\ntransform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0) scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1)) rotate(var(--tw-exit-rotate, 0))\n}\n}\n:where([data-timon-in-tinyasr]) .running, :where([data-timon-in-tinyasr]).running {\nanimation-play-state: running\n}\n:where([data-timon-in-tinyasr]) .hover\\:underline:hover, :where([data-timon-in-tinyasr]).hover\\:underline:hover {\ntext-decoration-line: underline\n}";

// src/client/engine.ts
import { toast } from "@timon/system";
import { getLocale as getLocale2 } from "@timon/ui";

// src/client/format.ts
import { getLocale } from "@timon/ui";
function megabytes(bytes) {
  const value = bytes / 1e6;
  return new Intl.NumberFormat(getLocale(), { style: "unit", unit: "megabyte", unitDisplay: "short", maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
}
function languageName(code, inSentence = false) {
  const locale = getLocale();
  const name = new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  return inSentence ? name : name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

// src/client/transcript.ts
function textOf(words) {
  if (!Array.isArray(words)) return "";
  let text = "";
  for (const word of words) {
    if (word === null || typeof word !== "object") continue;
    const { text: said, join } = word;
    if (typeof said !== "string" || !said) continue;
    text += text && join !== true ? ` ${said}` : said;
  }
  return text.replace(/\s*(?:\.{3}|…)$/, "");
}
function transcriptOf(events) {
  const out = { finals: [], partial: null };
  if (!Array.isArray(events)) return out;
  for (const event of events) {
    if (event === null || typeof event !== "object") continue;
    const { type, words, open, tail } = event;
    if (type === "commit") {
      const text = textOf(words);
      if (text) out.finals.push(text);
      out.partial = null;
    } else if (type === "partial") {
      out.partial = textOf([...Array.isArray(open) ? open : [], ...Array.isArray(tail) ? tail : []]);
    }
  }
  return out;
}

// src/client/worker-source.ts
var API_VERSION = 10;
var WORKER_SOURCE = `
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

// src/client/recognizer.ts
var IDLE_MS = 5 * 6e4;
function supported() {
  return typeof Worker !== "undefined" && typeof WebAssembly !== "undefined" && typeof DecompressionStream !== "undefined";
}
function concat(chunks) {
  const all = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}
var LoadedWorker = class {
  constructor(language) {
    this.language = language;
    this.url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
    this.worker = new Worker(this.url);
    this.worker.onmessage = (message) => this.onReply(message.data);
    this.worker.onerror = (event) => this.crash(event.message || "the worker stopped");
  }
  language;
  worker;
  url;
  active = null;
  runs = 0;
  ready = null;
  gone = false;
  load(files) {
    return new Promise((resolve, reject) => {
      if (this.gone) {
        reject(new Error("closed"));
        return;
      }
      this.ready = { resolve, reject };
      this.worker.postMessage({ type: "load", ...files }, [files.engine, files.vad, files.model]);
    });
  }
  start(handlers) {
    const id = this.runs += 1;
    let waiting = [];
    let busy = false;
    let stopping = false;
    const send = () => {
      if (this.gone || this.active?.id !== id || busy) return;
      if (waiting.length > 0) {
        const pcm = concat(waiting);
        waiting = [];
        busy = true;
        this.worker.postMessage({ type: "feed", id, pcm }, [pcm.buffer]);
      } else if (stopping) {
        busy = true;
        this.worker.postMessage({ type: "stop", id });
      }
    };
    const run = {
      feed: (pcm) => {
        if (stopping) return;
        waiting.push(pcm);
        send();
      },
      stop: () => new Promise((resolve) => {
        const { active } = this;
        if (this.gone || active?.id !== id) {
          resolve();
          return;
        }
        active.finished = resolve;
        stopping = true;
        send();
      }),
      cancel: () => {
        waiting = [];
        if (this.gone || this.active?.id !== id) return;
        this.active.finished?.();
        this.active = null;
        this.worker.postMessage({ type: "cancel" });
      }
    };
    return new Promise((resolve, reject) => {
      if (this.gone) {
        reject(new Error("closed"));
        return;
      }
      this.active = {
        id,
        finished: null,
        onCrash: handlers.onCrash,
        started: () => resolve(run),
        failed: reject,
        onTranscript: (transcript) => {
          handlers.onTranscript(transcript);
          busy = false;
          send();
        }
      };
      this.worker.postMessage({ type: "start", id, language: this.language });
    });
  }
  close() {
    if (this.gone) return;
    this.gone = true;
    this.worker.terminate();
    URL.revokeObjectURL(this.url);
    this.ready?.reject(new Error("closed"));
    this.active?.failed(new Error("closed"));
    this.active?.finished?.();
    this.active = null;
  }
  crash(message) {
    const { active, ready } = this;
    ready?.reject(new Error(message));
    active?.failed(new Error(message));
    active?.onCrash(message);
    this.close();
  }
  onReply(reply) {
    if (this.gone) return;
    switch (reply.type) {
      case "loaded":
        this.ready?.resolve();
        this.ready = null;
        return;
      case "failed":
        this.crash(reply.message);
        return;
      default:
    }
    const { active } = this;
    if (active?.id !== reply.id) return;
    if (reply.type === "started") active.started();
    else {
      if (reply.type === "finished") this.active = null;
      active.onTranscript(transcriptOf(reply.events));
      if (reply.type === "finished") active.finished?.();
    }
  }
};
function createRecognizer(read) {
  let current = null;
  let loading = null;
  let idle;
  function rest() {
    clearTimeout(idle);
    idle = setTimeout(close, IDLE_MS);
  }
  function close() {
    clearTimeout(idle);
    current?.close();
    current = null;
    loading = null;
  }
  async function loaded(language) {
    if (current && !current.gone && current.language === language && loading) return loading;
    close();
    const worker = new LoadedWorker(language);
    current = worker;
    loading = (async () => {
      try {
        const [engine, vad, model] = await Promise.all([read("engine"), read("vad"), read(language)]);
        await worker.load({ engine, vad, model });
        return worker;
      } catch (error) {
        worker.close();
        throw error;
      }
    })();
    return loading;
  }
  return {
    async start(language, handlers) {
      clearTimeout(idle);
      try {
        return await (await loaded(language)).start(handlers);
      } finally {
        rest();
      }
    },
    /** Called when a dictation ends: the countdown starts from there. */
    rest,
    /** Holds the worker for the time of a dictation. */
    hold: () => {
      clearTimeout(idle);
    },
    close
  };
}

// src/client/store.ts
import { machineLocalStorage } from "@timon/system";
var POLL_MS = 700;
var LANGUAGE_KEY = "timon.dictation.tinyasr";
var isLanguage = (value) => value === "en" || value === "fr";
function createStore(api) {
  let snapshot = null;
  let failed = false;
  let timer;
  let asked = 0;
  const listeners = /* @__PURE__ */ new Set();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  async function request(path, method) {
    const turn = asked += 1;
    clearTimeout(timer);
    let next = null;
    try {
      const response = await api(path, { method, cache: "no-store" });
      if (response.ok) next = await response.json();
    } catch {
    }
    if (turn !== asked) return next;
    failed = next === null;
    if (next) snapshot = next;
    if (listeners.size > 0 && snapshot?.models.some((model) => model.status === "downloading")) {
      timer = setTimeout(() => {
        void refresh();
      }, POLL_MS);
    }
    notify();
    return next;
  }
  const refresh = () => request("models", "GET");
  return {
    snapshot: () => snapshot,
    failed: () => failed,
    refresh,
    subscribe(listener) {
      listeners.add(listener);
      void refresh();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) clearTimeout(timer);
      };
    },
    add: (language) => request(`models/${language}`, "POST"),
    remove: (language) => request(`models/${language}`, "DELETE"),
    async read(name) {
      const response = await api(`files/${name}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`the daemon answered ${response.status}`);
      return response.arrayBuffer();
    },
    /** The language chosen in the panel; null: the one of the interface. */
    language() {
      try {
        const value = machineLocalStorage()?.getItem(LANGUAGE_KEY);
        return isLanguage(value) ? value : null;
      } catch {
        return null;
      }
    },
    setLanguage(language) {
      try {
        machineLocalStorage()?.setItem(LANGUAGE_KEY, language);
      } catch {
      }
      notify();
    }
  };
}
function effectiveLanguage(store, surface) {
  const chosen = store.language();
  if (chosen) return chosen;
  const code = surface?.toLowerCase().split(/[-_]/)[0];
  if (isLanguage(code)) return code;
  return store.snapshot()?.models.find((model) => model.status === "ready")?.language ?? "en";
}

// src/client/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  engine: "TinyASR (experimentell)",
  language: "Gesprochene Sprache",
  model: "Modell: {language}",
  notDownloaded: "{size} herunterzuladen",
  downloading: "Wird heruntergeladen… {received} von {total}",
  downloaded: "Heruntergeladen, {size}",
  download: "Herunterladen",
  cancel: "Abbrechen",
  delete: "Löschen",
  retry: "Wiederholen",
  notAllowed: "Dein Konto kann die Einstellungen nicht ändern.",
  unreachable: "Timon konnte den Zustand der TinyASR-Modelle nicht lesen.",
  unsupported: "Dieser Browser kann TinyASR nicht ausführen.",
  missingModel: "Das TinyASR-Modell ist nicht heruntergeladen ({language}). Lade es in den Einstellungen unter „Sprache“ herunter.",
  stillDownloading: "Das TinyASR-Modell wird noch heruntergeladen ({language}).",
  errors: {
    network: "Der Download ist fehlgeschlagen: keine Verbindung. Prüfe dein Netzwerk und versuche es erneut.",
    http: "Der Downloadserver hat die Anfrage abgelehnt. Versuche es später erneut.",
    stalled: "Der Download stockt. Versuche es gleich noch einmal.",
    integrity: "Die heruntergeladene Datei ist nicht die erwartete und wurde gelöscht. Versuche es erneut, um sie neu herunterzuladen.",
    diskFull: "Nicht genug Speicherplatz: Das Modell braucht {size}. Gib Platz frei und versuche es erneut.",
    io: "Das Modell konnte nicht auf die Festplatte geschrieben werden. Versuche es erneut."
  }
};

// locales/en.json
var en_default = {
  engine: "TinyASR (experimental)",
  language: "Spoken language",
  model: "Model: {language}",
  notDownloaded: "{size} to download",
  downloading: "Downloading… {received} of {total}",
  downloaded: "Downloaded, {size}",
  download: "Download",
  cancel: "Cancel",
  delete: "Delete",
  retry: "Retry",
  notAllowed: "Your account cannot change the settings.",
  unreachable: "Timon could not read the state of the TinyASR models.",
  unsupported: "This browser cannot run TinyASR.",
  missingModel: "The TinyASR model is not downloaded ({language}). Download it in the Voice settings.",
  stillDownloading: "The TinyASR model is still downloading ({language}).",
  errors: {
    network: "The download failed: no connection. Check your network and retry.",
    http: "The download server refused the request. Retry later.",
    stalled: "The download stalled. Retry in a moment.",
    integrity: "The downloaded file is not the expected one, so it was deleted. Retry to download it again.",
    diskFull: "Not enough disk space: the model needs {size}. Free some space and retry.",
    io: "The model could not be written to disk. Retry."
  }
};

// locales/es.json
var es_default = {
  engine: "TinyASR (experimental)",
  language: "Idioma hablado",
  model: "Modelo: {language}",
  notDownloaded: "{size} por descargar",
  downloading: "Descargando… {received} de {total}",
  downloaded: "Descargado, {size}",
  download: "Descargar",
  cancel: "Cancelar",
  delete: "Eliminar",
  retry: "Reintentar",
  notAllowed: "Tu cuenta no puede cambiar los ajustes.",
  unreachable: "Timon no pudo leer el estado de los modelos de TinyASR.",
  unsupported: "Este navegador no puede ejecutar TinyASR.",
  missingModel: "El modelo de TinyASR no está descargado ({language}). Descárgalo en los ajustes de Voz.",
  stillDownloading: "El modelo de TinyASR aún se está descargando ({language}).",
  errors: {
    network: "La descarga falló: sin conexión. Comprueba tu red y vuelve a intentarlo.",
    http: "El servidor de descarga rechazó la solicitud. Vuelve a intentarlo más tarde.",
    stalled: "La descarga se estancó. Vuelve a intentarlo en un momento.",
    integrity: "El archivo descargado no es el esperado y se ha eliminado. Reintenta para descargarlo de nuevo.",
    diskFull: "No hay espacio suficiente en el disco: el modelo necesita {size}. Libera espacio y vuelve a intentarlo.",
    io: "No se pudo escribir el modelo en el disco. Vuelve a intentarlo."
  }
};

// locales/fr.json
var fr_default = {
  engine: "TinyASR (expérimental)",
  language: "Langue parlée",
  model: "Modèle : {language}",
  notDownloaded: "{size} à télécharger",
  downloading: "Téléchargement… {received} sur {total}",
  downloaded: "Téléchargé, {size}",
  download: "Télécharger",
  cancel: "Annuler",
  delete: "Supprimer",
  retry: "Réessayer",
  notAllowed: "Votre compte ne peut pas modifier les réglages.",
  unreachable: "Timon n'a pas pu lire l'état des modèles TinyASR.",
  unsupported: "Ce navigateur ne peut pas faire tourner TinyASR.",
  missingModel: "Le modèle TinyASR n'est pas téléchargé ({language}). Téléchargez-le dans les réglages Voix.",
  stillDownloading: "Le modèle TinyASR est encore en cours de téléchargement ({language}).",
  errors: {
    network: "Le téléchargement a échoué : pas de connexion. Vérifiez le réseau et réessayez.",
    http: "Le serveur de téléchargement a refusé la requête. Réessayez plus tard.",
    stalled: "Le téléchargement est bloqué. Réessayez dans un moment.",
    integrity: "Le fichier téléchargé n'est pas celui attendu : il a été supprimé. Réessayez pour le retélécharger.",
    diskFull: "Espace disque insuffisant : le modèle occupe {size}. Libérez de la place et réessayez.",
    io: "Le modèle n'a pas pu être écrit sur le disque. Réessayez."
  }
};

// locales/it.json
var it_default = {
  engine: "TinyASR (sperimentale)",
  language: "Lingua parlata",
  model: "Modello: {language}",
  notDownloaded: "{size} da scaricare",
  downloading: "Download in corso… {received} di {total}",
  downloaded: "Scaricato, {size}",
  download: "Scarica",
  cancel: "Annulla",
  delete: "Elimina",
  retry: "Riprova",
  notAllowed: "Il tuo account non può modificare le impostazioni.",
  unreachable: "Timon non è riuscito a leggere lo stato dei modelli TinyASR.",
  unsupported: "Questo browser non può eseguire TinyASR.",
  missingModel: "Il modello TinyASR non è scaricato ({language}). Scaricalo nelle impostazioni Voce.",
  stillDownloading: "Il modello TinyASR è ancora in fase di download ({language}).",
  errors: {
    network: "Download non riuscito: nessuna connessione. Controlla la rete e riprova.",
    http: "Il server di download ha rifiutato la richiesta. Riprova più tardi.",
    stalled: "Il download si è bloccato. Riprova tra un momento.",
    integrity: "Il file scaricato non è quello previsto ed è stato eliminato. Riprova per scaricarlo di nuovo.",
    diskFull: "Spazio su disco insufficiente: il modello richiede {size}. Libera spazio e riprova.",
    io: "Impossibile scrivere il modello su disco. Riprova."
  }
};

// locales/ja.json
var ja_default = {
  engine: "TinyASR (試験版)",
  language: "話す言語",
  model: "モデル: {language}",
  notDownloaded: "ダウンロードサイズ {size}",
  downloading: "ダウンロード中… {total} 中 {received}",
  downloaded: "ダウンロード済み、{size}",
  download: "ダウンロード",
  cancel: "キャンセル",
  delete: "削除",
  retry: "再試行",
  notAllowed: "このアカウントでは設定を変更できません。",
  unreachable: "TinyASR モデルの状態を読み取れませんでした。",
  unsupported: "このブラウザーでは TinyASR を実行できません。",
  missingModel: "TinyASR モデルがダウンロードされていません ({language})。音声の設定でダウンロードしてください。",
  stillDownloading: "TinyASR モデルはまだダウンロード中です ({language})。",
  errors: {
    network: "ダウンロードに失敗しました: 接続がありません。ネットワークを確認して再試行してください。",
    http: "ダウンロードサーバーがリクエストを拒否しました。後で再試行してください。",
    stalled: "ダウンロードが止まりました。しばらくしてから再試行してください。",
    integrity: "ダウンロードしたファイルが想定と異なるため削除しました。再試行すると再ダウンロードします。",
    diskFull: "ディスクの空き容量が不足しています: モデルには {size} 必要です。空き容量を確保して再試行してください。",
    io: "モデルをディスクに書き込めませんでした。再試行してください。"
  }
};

// locales/ko.json
var ko_default = {
  engine: "TinyASR (실험적)",
  language: "말하는 언어",
  model: "모델: {language}",
  notDownloaded: "다운로드 크기 {size}",
  downloading: "다운로드 중… {total} 중 {received}",
  downloaded: "다운로드됨, {size}",
  download: "다운로드",
  cancel: "취소",
  delete: "삭제",
  retry: "다시 시도",
  notAllowed: "이 계정으로는 설정을 변경할 수 없습니다.",
  unreachable: "TinyASR 모델의 상태를 읽을 수 없습니다.",
  unsupported: "이 브라우저에서는 TinyASR을 실행할 수 없습니다.",
  missingModel: "TinyASR 모델이 다운로드되지 않았습니다 ({language}). 음성 설정에서 다운로드하세요.",
  stillDownloading: "TinyASR 모델을 아직 다운로드하는 중입니다 ({language}).",
  errors: {
    network: "다운로드 실패: 연결 없음. 네트워크를 확인한 뒤 다시 시도하세요.",
    http: "다운로드 서버가 요청을 거부했습니다. 나중에 다시 시도하세요.",
    stalled: "다운로드가 멈췄습니다. 잠시 후 다시 시도하세요.",
    integrity: "다운로드한 파일이 예상한 파일과 달라 삭제했습니다. 다시 시도하면 다시 다운로드합니다.",
    diskFull: "디스크 공간이 부족합니다: 모델에 {size}이(가) 필요합니다. 공간을 확보한 뒤 다시 시도하세요.",
    io: "모델을 디스크에 쓸 수 없습니다. 다시 시도하세요."
  }
};

// locales/nl.json
var nl_default = {
  engine: "TinyASR (experimenteel)",
  language: "Gesproken taal",
  model: "Model: {language}",
  notDownloaded: "{size} te downloaden",
  downloading: "Downloaden… {received} van {total}",
  downloaded: "Gedownload, {size}",
  download: "Downloaden",
  cancel: "Annuleren",
  delete: "Verwijderen",
  retry: "Opnieuw proberen",
  notAllowed: "Je account kan de instellingen niet wijzigen.",
  unreachable: "Timon kon de status van de TinyASR-modellen niet lezen.",
  unsupported: "Deze browser kan TinyASR niet uitvoeren.",
  missingModel: "Het TinyASR-model is niet gedownload ({language}). Download het in de instellingen onder Spraak.",
  stillDownloading: "Het TinyASR-model wordt nog gedownload ({language}).",
  errors: {
    network: "De download is mislukt: geen verbinding. Controleer je netwerk en probeer het opnieuw.",
    http: "De downloadserver weigerde het verzoek. Probeer het later opnieuw.",
    stalled: "De download staat stil. Probeer het zo meteen opnieuw.",
    integrity: "Het gedownloade bestand is niet het verwachte en is verwijderd. Probeer het opnieuw om het nogmaals te downloaden.",
    diskFull: "Onvoldoende schijfruimte: het model heeft {size} nodig. Maak ruimte vrij en probeer het opnieuw.",
    io: "Het model kon niet naar schijf worden geschreven. Probeer het opnieuw."
  }
};

// locales/pl.json
var pl_default = {
  engine: "TinyASR (eksperymentalny)",
  language: "Język mówiony",
  model: "Model: {language}",
  notDownloaded: "{size} do pobrania",
  downloading: "Pobieranie… {received} z {total}",
  downloaded: "Pobrano, {size}",
  download: "Pobierz",
  cancel: "Anuluj",
  delete: "Usuń",
  retry: "Ponów",
  notAllowed: "Twoje konto nie może zmieniać ustawień.",
  unreachable: "Timon nie mógł odczytać stanu modeli TinyASR.",
  unsupported: "Ta przeglądarka nie może uruchomić TinyASR.",
  missingModel: "Model TinyASR nie jest pobrany ({language}). Pobierz go w ustawieniach Głos.",
  stillDownloading: "Model TinyASR jest jeszcze pobierany ({language}).",
  errors: {
    network: "Pobieranie nie powiodło się: brak połączenia. Sprawdź sieć i spróbuj ponownie.",
    http: "Serwer pobierania odrzucił żądanie. Spróbuj później.",
    stalled: "Pobieranie utknęło. Spróbuj ponownie za chwilę.",
    integrity: "Pobrany plik nie jest tym oczekiwanym i został usunięty. Ponów, aby pobrać go jeszcze raz.",
    diskFull: "Za mało miejsca na dysku: model potrzebuje {size}. Zwolnij miejsce i spróbuj ponownie.",
    io: "Nie udało się zapisać modelu na dysku. Spróbuj ponownie."
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  engine: "TinyASR (experimental)",
  language: "Idioma falado",
  model: "Modelo: {language}",
  notDownloaded: "{size} para baixar",
  downloading: "Baixando… {received} de {total}",
  downloaded: "Baixado, {size}",
  download: "Baixar",
  cancel: "Cancelar",
  delete: "Excluir",
  retry: "Tentar novamente",
  notAllowed: "Sua conta não pode alterar as configurações.",
  unreachable: "O Timon não conseguiu ler o estado dos modelos do TinyASR.",
  unsupported: "Este navegador não consegue executar o TinyASR.",
  missingModel: "O modelo do TinyASR não foi baixado ({language}). Baixe-o nas configurações de Voz.",
  stillDownloading: "O modelo do TinyASR ainda está sendo baixado ({language}).",
  errors: {
    network: "O download falhou: sem conexão. Verifique sua rede e tente novamente.",
    http: "O servidor de download recusou a requisição. Tente novamente mais tarde.",
    stalled: "O download travou. Tente novamente daqui a pouco.",
    integrity: "O arquivo baixado não é o esperado e foi excluído. Tente novamente para baixá-lo de novo.",
    diskFull: "Espaço em disco insuficiente: o modelo precisa de {size}. Libere espaço e tente novamente.",
    io: "Não foi possível gravar o modelo no disco. Tente novamente."
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  engine: "TinyASR（实验性）",
  language: "口述语言",
  model: "模型：{language}",
  notDownloaded: "需下载 {size}",
  downloading: "正在下载… {received} / {total}",
  downloaded: "已下载，{size}",
  download: "下载",
  cancel: "取消",
  delete: "删除",
  retry: "重试",
  notAllowed: "你的账户无法更改设置。",
  unreachable: "Timon 无法读取 TinyASR 模型的状态。",
  unsupported: "此浏览器无法运行 TinyASR。",
  missingModel: "TinyASR 模型尚未下载（{language}）。请在“语音”设置中下载。",
  stillDownloading: "TinyASR 模型仍在下载中（{language}）。",
  errors: {
    network: "下载失败：网络未连接。请检查网络后重试。",
    http: "下载服务器拒绝了请求。请稍后重试。",
    stalled: "下载已停滞。请稍后重试。",
    integrity: "下载的文件与预期不符，已被删除。请重试以重新下载。",
    diskFull: "磁盘空间不足：模型需要 {size}。请释放一些空间后重试。",
    io: "无法将模型写入磁盘。请重试。"
  }
};

// src/client/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/client/engine.ts
var ENGINE_ID = "tinyasr";
function createEngine(store, recognizer) {
  let takeOver = null;
  return {
    id: ENGINE_ID,
    get label() {
      return t("engine");
    },
    languages: { codes: ["en", "fr"], mode: "required" },
    interim: "live",
    async availability() {
      if (!supported()) return { state: "unavailable", reason: t("unsupported") };
      const known = await store.refresh();
      if (!known) return { state: "unavailable", reason: t("unreachable") };
      const language = effectiveLanguage(store, getLocale2());
      return known.models.some((model) => model.language === language && model.status === "ready") ? { state: "ready" } : { state: "needs-setup" };
    },
    async start({ language: surface, signal, onEvent }) {
      let ended = false;
      const end = () => {
        if (ended) return;
        ended = true;
        signal.removeEventListener("abort", abort);
        if (takeOver === replaced) takeOver = null;
        recognizer.rest();
        onEvent({ type: "stopped" });
      };
      const fail = (code, message) => {
        if (ended) return;
        onEvent({ type: "error", code, message, fatal: true });
        end();
      };
      let run = null;
      const abort = () => {
        run?.cancel();
        end();
      };
      const replaced = () => {
        run?.cancel();
        fail("busy", "");
      };
      const language = effectiveLanguage(store, surface);
      const model = (await store.refresh())?.models.find((one) => one.language === language);
      if (model?.status !== "ready") {
        toast.error(model?.status === "downloading" ? t("stillDownloading", { language: languageName(language, true) }) : t("missingModel", { language: languageName(language, true) }));
        fail("needs-setup", "");
        throw new Error("the model is not downloaded");
      }
      if (signal.aborted) {
        end();
        throw new Error("aborted");
      }
      takeOver?.();
      takeOver = replaced;
      signal.addEventListener("abort", abort, { once: true });
      try {
        run = await recognizer.start(language, {
          onTranscript({ finals, partial }) {
            if (ended) return;
            for (const text of finals) onEvent({ type: "final", text });
            if (partial !== null) onEvent({ type: "partial", text: partial });
          },
          onCrash: (message) => {
            if (run) fail("crashed", message);
          }
        });
      } catch (error) {
        fail("crashed", error instanceof Error ? error.message : "");
        throw error;
      }
      if (ended) {
        run.cancel();
        throw new Error("aborted");
      }
      recognizer.hold();
      const started = run;
      return {
        feed(pcm) {
          if (!ended) started.feed(pcm);
        },
        async stop() {
          await started.stop();
          end();
        },
        cancel: abort
      };
    }
  };
}

// src/client/panel.tsx
import { createElement, useEffect, useId, useReducer, useState } from "react";
import { Button, getLocale as getLocale3, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@timon/ui";
var UPSTREAM = "https://huggingface.co/TelegramMessenger/TinyASR";
var ERRORS = {
  network: "errors.network",
  http: "errors.http",
  stalled: "errors.stalled",
  integrity: "errors.integrity",
  "disk-full": "errors.diskFull",
  io: "errors.io"
};
function panelOf(store) {
  return function TinyAsrSettings() {
    const [, repaint] = useReducer((n) => n + 1, 0);
    const languageId = useId();
    useEffect(() => store.subscribe(repaint), []);
    const known = store.snapshot();
    const language = effectiveLanguage(store, getLocale3());
    return /* @__PURE__ */ createElement("div", { className: "space-y-4" }, /* @__PURE__ */ createElement("div", { className: "flex items-center justify-between gap-3" }, /* @__PURE__ */ createElement("label", { htmlFor: languageId, className: "text-[13px] font-medium" }, t("language")), /* @__PURE__ */ createElement(Select, { value: language, onValueChange: (next) => {
      if (isLanguage(next)) store.setLanguage(next);
    } }, /* @__PURE__ */ createElement(SelectTrigger, { id: languageId, className: "h-7 w-40 max-w-[60%] shrink-0 text-[12px]" }, /* @__PURE__ */ createElement(SelectValue, null)), /* @__PURE__ */ createElement(SelectContent, null, ["en", "fr"].map((code) => /* @__PURE__ */ createElement(SelectItem, { key: code, value: code }, languageName(code)))))), store.failed() ? /* @__PURE__ */ createElement("p", { role: "alert", className: "text-xs text-destructive" }, t("unreachable")) : null, known?.models.map((model) => /* @__PURE__ */ createElement(ModelRow, { key: model.language, model, editable: known.editable, store })), /* @__PURE__ */ createElement("p", { className: "text-xs text-muted-foreground" }, /* @__PURE__ */ createElement("a", { href: UPSTREAM, target: "_blank", rel: "noreferrer noopener", className: "underline-offset-2 hover:underline" }, "TinyASR · Apache-2.0")));
  };
}
function ModelRow({ model, editable, store }) {
  const [removing, setRemoving] = useState(false);
  const name = t("model", { language: languageName(model.language, true) });
  const total = megabytes(model.totalBytes);
  const remove = () => {
    setRemoving(true);
    void store.remove(model.language).finally(() => setRemoving(false));
  };
  const downloading = model.status === "downloading";
  const label = downloading ? t("cancel") : model.status === "ready" ? t("delete") : model.status === "error" ? t("retry") : t("download");
  return /* @__PURE__ */ createElement("div", { className: "space-y-2" }, /* @__PURE__ */ createElement("div", { className: "flex items-center justify-between gap-3" }, /* @__PURE__ */ createElement("div", { className: "min-w-0" }, /* @__PURE__ */ createElement("p", { className: "text-[13px] font-medium leading-snug" }, name), /* @__PURE__ */ createElement("p", { role: model.error ? "alert" : "status", className: `mt-0.5 break-words text-xs tabular-nums ${model.error ? "text-destructive" : "text-muted-foreground"}` }, downloading ? t("downloading", { received: megabytes(model.receivedBytes), total }) : model.status === "ready" ? t("downloaded", { size: total }) : model.error ? t(ERRORS[model.error], { size: total }) : t("notDownloaded", { size: total }))), /* @__PURE__ */ createElement(
    Button,
    {
      type: "button",
      variant: "outline",
      size: "sm",
      className: "h-7 shrink-0 text-xs",
      "aria-label": `${label} (${name})`,
      disabled: !editable || removing,
      title: editable ? void 0 : t("notAllowed"),
      onClick: downloading || model.status === "ready" ? remove : () => {
        void store.add(model.language);
      }
    },
    label
  )), downloading ? /* @__PURE__ */ createElement(
    "div",
    {
      role: "progressbar",
      "aria-label": name,
      "aria-valuemin": 0,
      "aria-valuemax": model.totalBytes,
      "aria-valuenow": model.receivedBytes,
      className: "h-1.5 overflow-hidden rounded-full bg-muted"
    },
    /* @__PURE__ */ createElement("div", { className: "h-full rounded-full bg-primary transition-[width]", style: { width: `${model.totalBytes ? model.receivedBytes / model.totalBytes * 100 : 0}%` } })
  ) : null);
}

// src/client.tsx
var PLUGIN = "tinyasr";
function apply(ctx) {
  const store = createStore(ctx.api);
  const recognizer = createRecognizer(store.read);
  ctx.effect(() => installPackageStyles(PLUGIN, styles_default));
  ctx.effect(() => () => recognizer.close());
  ctx.slots.register(
    { slot: "dictation.engine", key: ENGINE_ID, dictation: createEngine(store, recognizer) },
    scopedToPackage(PLUGIN, panelOf(store))
  );
}
export {
  apply
};
