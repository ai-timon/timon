// src/model-view.ts
import { formatNumber } from "@timon/ui";
function modelView(state, accepted) {
  if (!state) return { phase: "loading", receivedBytes: 0, totalBytes: 0, percent: 0, error: null };
  return modelStateView(state.engine, state.model, accepted);
}
function modelStateView(engine, model, accepted) {
  const base = {
    receivedBytes: model.receivedBytes,
    totalBytes: model.totalBytes,
    percent: model.totalBytes > 0 ? Math.min(100, Math.floor(model.receivedBytes / model.totalBytes * 100)) : 0,
    error: null
  };
  if (engine !== "available") return { ...base, phase: "unavailable" };
  switch (model.status) {
    case "ready":
      return { ...base, phase: "ready", percent: 100 };
    case "downloading":
      return { ...base, phase: "downloading" };
    case "verifying":
      return { ...base, phase: "verifying" };
    case "error":
      return { ...base, phase: "error", error: model.error ?? "io" };
    case "partial":
      return { ...base, phase: accepted ? "paused" : "consent" };
    case "absent":
      return { ...base, phase: "consent" };
  }
}
function formatBytes(bytes, locale) {
  const megabytes = bytes / 1e6;
  if (megabytes >= 1e3) {
    return formatNumber(megabytes / 1e3, { style: "unit", unit: "gigabyte", unitDisplay: "short", maximumFractionDigits: 1 }, locale);
  }
  return formatNumber(megabytes, { style: "unit", unit: "megabyte", unitDisplay: "short", maximumFractionDigits: megabytes < 10 ? 1 : 0 }, locale);
}
var LARGE_DOWNLOAD_BYTES = 1e9;
function confirmsDownload(entry) {
  return entry.sizeBytes >= LARGE_DOWNLOAD_BYTES;
}
function modelErrorKey(error) {
  return `dictation.model.errors.${error === "disk-full" ? "diskFull" : error}`;
}
var NO_LANGUAGE = "und";
function catalogLanguages(listing) {
  const codes = new Set(listing.flatMap((entry) => entry.languages.codes).filter((code) => code !== NO_LANGUAGE));
  return [...codes].sort();
}
function covers(listing, code) {
  return listing === null || listing.some((entry) => entry.languages.codes.includes(code));
}
function effectiveLanguage(chosen, fallback, listing) {
  if (chosen === "auto") return "auto";
  if (chosen && covers(listing, chosen)) return chosen;
  if (fallback && fallback !== "auto" && covers(listing, fallback)) return fallback;
  return "auto";
}
function canTake(entry, lang) {
  if (entry.languages.mode === "auto") return true;
  return lang !== "auto" && entry.languages.codes.includes(lang);
}
var isReady = (entry) => entry.state.status === "ready";
function automaticModel(lang, listing, usable = isReady) {
  if (lang !== "auto") {
    const forced = listing.find((entry) => entry.languages.mode === "forced" && entry.languages.codes.includes(lang) && usable(entry));
    if (forced) return forced;
    const detecting = listing.find((entry) => entry.languages.mode === "auto" && entry.languages.codes.includes(lang) && usable(entry));
    if (detecting) return detecting;
  }
  return listing.find((entry) => entry.languages.mode === "auto" && usable(entry)) ?? null;
}
function chosenModel(lang, settings, listing) {
  const id = settings.models[lang];
  const entry = id ? listing.find((candidate) => candidate.id === id) : void 0;
  return entry && isReady(entry) && canTake(entry, lang) ? entry : void 0;
}
function activeModel(lang, settings, listing) {
  return chosenModel(lang, settings, listing) ?? automaticModel(lang, listing);
}
function modelChoices(lang, listing) {
  return listing.filter((entry) => isReady(entry) && canTake(entry, lang));
}
function recommendedModel(lang, listing) {
  return automaticModel(lang, listing, (entry) => entry.origin.kind !== "local" || isReady(entry));
}
function preciseSuggestion(lang, listing) {
  if (lang === "auto") return null;
  const current = automaticModel(lang, listing);
  if (!current || current.languages.mode !== "auto") return null;
  const precise = listing.find((entry) => entry.origin.kind === "builtin" && entry.languages.mode === "forced" && entry.languages.codes.includes(lang) && !isReady(entry));
  return precise ?? null;
}
function languageName(code, locale, inSentence = false) {
  try {
    const name = new Intl.DisplayNames([locale], { type: "language" }).of(code);
    if (!name || name === code) return code;
    return inSentence ? name : name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return code;
  }
}

// src/desktop-speech.ts
var DICTATION_SAMPLE_RATE = 16e3;
var MAX_FEED_SAMPLES = DICTATION_SAMPLE_RATE * 2;
var MODEL_TIERS = ["precise"];
var ENGINES = ["available", "unsupported-platform", "not-installed"];
var STATUSES = ["absent", "partial", "downloading", "verifying", "ready", "error"];
var MODEL_ERRORS = ["network", "http", "stalled", "integrity", "disk-full", "io"];
var ENGINE_ERRORS = ["engine-unavailable", "model-missing", "init-failed", "engine-crashed", "decode-failed", "busy"];
var MIC_STATUSES = ["granted", "denied", "restricted", "not-determined", "unknown"];
var LANGUAGE_MODES = ["auto", "forced", "required"];
var INTERIM_MODES = ["live", "delayed", "final-only"];
var PACK_ERRORS = ["invalid", "unknown-family", "exists", "declined", "busy", "engine-unavailable", "not-found", "unavailable"];
var IMPORT_ERRORS = [
  "cancelled",
  "busy",
  "engine-unavailable",
  "not-a-folder",
  "symlink",
  "special-file",
  "nested-folder",
  "extension",
  "file-name",
  "too-many-files",
  "too-large",
  "family-needed",
  "roles",
  "languages-needed",
  "unsupported-family",
  "unsafe-graph",
  "changed",
  "disk-full",
  "load-failed",
  "io"
];
var MODEL_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;
var PLUGIN_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
var FAMILY = /^[a-z0-9][a-z0-9-]{0,39}$/;
var LANGUAGE = /^[a-z]{2,3}$/;
var UNSAFE_TEXT = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
var MAX_LISTED_MODELS = 64;
function record(value) {
  return value !== null && typeof value === "object" ? value : null;
}
function count(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function readModelState(value) {
  const v = record(value);
  if (!v) return null;
  if (typeof v.modelId !== "string" || typeof v.status !== "string" || !STATUSES.includes(v.status)) return null;
  if (!count(v.receivedBytes) || !count(v.totalBytes)) return null;
  const error = v.error === null || v.error === void 0 ? null : typeof v.error === "string" && MODEL_ERRORS.includes(v.error) ? v.error : "io";
  return { modelId: v.modelId, status: v.status, receivedBytes: v.receivedBytes, totalBytes: v.totalBytes, error };
}
function readSpeechState(value) {
  const v = record(value);
  if (!v || typeof v.engine !== "string" || !ENGINES.includes(v.engine)) return null;
  const model = readModelState(v.model);
  if (!model) return null;
  return { engine: v.engine, model, sessionId: typeof v.sessionId === "string" ? v.sessionId : null };
}
function text(value, max) {
  if (typeof value !== "string") return null;
  const clean = value.replace(UNSAFE_TEXT, "").trim().slice(0, max);
  return clean || null;
}
function readOrigin(value) {
  const v = record(value);
  if (v?.kind === "builtin" || v?.kind === "local") return { kind: v.kind };
  if (v?.kind === "pack" && typeof v.pluginId === "string" && PLUGIN_ID.test(v.pluginId)) return { kind: "pack", pluginId: v.pluginId };
  return null;
}
function readLicense(value) {
  const v = record(value);
  const spdx = text(v?.spdx, 64);
  const attribution = text(v?.attribution, 300);
  if (!spdx || !attribution) return null;
  let url = null;
  if (typeof v?.url === "string") {
    try {
      url = new URL(v.url).protocol === "https:" ? v.url : null;
    } catch {
      url = null;
    }
  }
  return { spdx, attribution, url };
}
function filesSize(value) {
  if (!Array.isArray(value)) return 0;
  let total = 0;
  for (const file of value) {
    const size = record(file)?.sizeBytes;
    if (!count(size)) return 0;
    total += size;
  }
  return total;
}
function readListing(value) {
  const v = record(value);
  const model = record(v?.model);
  const languages = record(model?.languages);
  const state = readModelState(v?.state);
  const origin = readOrigin(v?.origin);
  if (!v || typeof v.id !== "string" || !MODEL_ID.test(v.id) || !state || state.modelId !== v.id || !languages || !origin) return null;
  const { codes, mode } = languages;
  if (typeof mode !== "string" || !LANGUAGE_MODES.includes(mode)) return null;
  if (!Array.isArray(codes) || !codes.every((code) => typeof code === "string" && LANGUAGE.test(code))) return null;
  const ram = record(model?.memory)?.ramBytes;
  const peak = record(model?.memory)?.peakRamBytes;
  const ramBytes = count(ram) && ram > 0 ? ram : null;
  const interim = record(model?.interim)?.mode;
  const tier = model?.tier;
  return {
    id: v.id,
    label: text(model?.label, 120) ?? v.id,
    family: typeof model?.family === "string" && FAMILY.test(model.family) ? model.family : null,
    origin,
    sizeBytes: filesSize(model?.files) || state.totalBytes,
    ramBytes,
    peakRamBytes: count(peak) && peak > 0 && peak >= (ramBytes ?? 0) ? peak : null,
    tier: typeof tier === "string" && MODEL_TIERS.includes(tier) ? tier : null,
    languages: { codes, mode },
    interim: typeof interim === "string" && INTERIM_MODES.includes(interim) ? interim : null,
    license: readLicense(model?.license),
    state
  };
}
function readModelListings(value) {
  if (!Array.isArray(value) || value.length > MAX_LISTED_MODELS) return null;
  return value.map(readListing).filter((entry) => entry !== null);
}
function engineError(value) {
  return typeof value === "string" && ENGINE_ERRORS.includes(value) ? value : "init-failed";
}
function readStartResult(value) {
  const v = record(value);
  if (v?.ok === true && typeof v.sessionId === "string" && v.sessionId) {
    const language = v.language === null ? null : typeof v.language === "string" && LANGUAGE.test(v.language) ? v.language : void 0;
    const known = typeof v.modelId === "string" && MODEL_ID.test(v.modelId) && language !== void 0 && typeof v.interim === "string" && INTERIM_MODES.includes(v.interim);
    return known ? { ok: true, sessionId: v.sessionId, session: { modelId: v.modelId, language: language ?? null, interim: v.interim } } : { ok: true, sessionId: v.sessionId };
  }
  return { ok: false, code: engineError(v?.code), message: typeof v?.message === "string" ? v.message : "" };
}
function readImportResult(value) {
  const v = record(value);
  const state = readModelState(v?.state);
  const id = record(v?.model)?.id;
  if (v?.ok === true && state && typeof id === "string" && id === state.modelId && MODEL_ID.test(id)) return { ok: true, modelId: id, state };
  const code = typeof v?.code === "string" && IMPORT_ERRORS.includes(v.code) && v.ok === false ? v.code : "io";
  const candidates = Array.isArray(v?.candidates) ? v.candidates.filter((family) => typeof family === "string" && FAMILY.test(family)).slice(0, 8) : [];
  return { ok: false, code, message: typeof v?.message === "string" ? v.message.slice(0, 300) : "", candidates };
}
function readPackResult(value) {
  const v = record(value);
  const state = readModelState(v?.state);
  if (v?.ok === true && state && typeof v.modelId === "string" && v.modelId === state.modelId && MODEL_ID.test(v.modelId)) {
    return { ok: true, modelId: v.modelId, state };
  }
  const code = v?.ok === false && typeof v.code === "string" && PACK_ERRORS.includes(v.code) ? v.code : "unavailable";
  return { ok: false, code, message: typeof v?.message === "string" ? v.message.slice(0, 300) : "" };
}
function readPackOffers(pluginId, value) {
  const v = record(value);
  if (!PLUGIN_ID.test(pluginId) || v?.pluginId !== pluginId || !Array.isArray(v.models)) return [];
  const offers = [];
  for (const entry of v.models.slice(0, 16)) {
    const id = record(entry)?.id;
    if (typeof id !== "string" || !MODEL_ID.test(id) || !id.startsWith(`${pluginId}.`)) continue;
    const listing = readListing({
      id,
      model: entry,
      origin: { kind: "pack", pluginId },
      state: { modelId: id, status: "absent", receivedBytes: 0, totalBytes: filesSize(record(entry)?.files), error: null }
    });
    if (listing) offers.push(listing);
  }
  return offers;
}
function readSpeechEvent(value) {
  const v = record(value);
  if (!v || typeof v.type !== "string") return null;
  if (v.type === "model-state") {
    const state = readModelState(v.state);
    return state ? { type: "model-state", state } : null;
  }
  if (typeof v.sessionId !== "string") return null;
  const sessionId = v.sessionId;
  switch (v.type) {
    case "partial":
    case "final":
      return typeof v.text === "string" ? { type: v.type, sessionId, text: v.text } : null;
    case "error":
      return { type: "error", sessionId, code: engineError(v.code), message: typeof v.message === "string" ? v.message : "" };
    case "stopped":
      return { type: "stopped", sessionId };
    default:
      return null;
  }
}
function isRawBridge(value) {
  const v = record(value);
  if (!v) return false;
  return ["getState", "downloadModel", "cancelDownload", "deleteModel", "startDictation", "feed", "stopDictation", "cancelDictation", "microphone", "onEvent"].every((name) => typeof v[name] === "function");
}
function wrapSpeechBridge(raw) {
  return {
    getState: async (modelId) => readSpeechState(await raw.getState(modelId)),
    downloadModel: async (modelId) => readModelState(await raw.downloadModel(modelId)),
    cancelDownload: async (modelId) => await raw.cancelDownload(modelId) === true,
    deleteModel: async (modelId) => readModelState(await raw.deleteModel(modelId)),
    startDictation: async (request = {}) => readStartResult(await raw.startDictation(request.modelId, request.language, request.interim)),
    listModels: async () => raw.listModels ? readModelListings(await raw.listModels().catch(() => null)) : null,
    importModel: async (request) => {
      if (!raw.importModel) return null;
      const clean = {};
      if (request?.family) clean.family = request.family;
      if (request?.languages?.length) clean.languages = [...request.languages];
      return readImportResult(await raw.importModel(Object.keys(clean).length ? clean : void 0).catch(() => ({ ok: false, code: "io" })));
    },
    proposePack: async (request) => {
      if (!raw.proposePack) return null;
      const answer = await raw.proposePack({ pluginId: request.pluginId, modelId: request.modelId }).catch(() => null);
      return readPackResult(answer);
    },
    feed: (sessionId, samples) => raw.feed(sessionId, samples),
    stopDictation: (sessionId) => raw.stopDictation(sessionId),
    cancelDictation: (sessionId) => raw.cancelDictation(sessionId),
    microphone: async (request) => {
      const answer = record(await raw.microphone(request));
      const status = answer?.status;
      return typeof status === "string" && MIC_STATUSES.includes(status) ? status : "unknown";
    },
    onEvent: (listener) => raw.onEvent((event) => {
      const parsed = readSpeechEvent(event);
      if (parsed) listener(parsed);
    })
  };
}
var cached = null;
function speechBridge() {
  if (typeof window === "undefined") return null;
  const raw = window.timonDesktop?.speech;
  if (cached && cached.raw === raw) return cached.bridge;
  const bridge = isRawBridge(raw) ? wrapSpeechBridge(raw) : null;
  cached = { raw, bridge };
  return bridge;
}

// src/plugin-packs.ts
var MAX_PACK_PLUGINS = 16;
var PLUGIN_ID2 = /^[a-z0-9][a-z0-9-]{1,39}$/;
async function json(fetchImpl, url) {
  try {
    const response = await fetchImpl(url, { cache: "no-store" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
function packPluginIds(value) {
  const plugins = value !== null && typeof value === "object" ? value.plugins : null;
  if (!Array.isArray(plugins)) return [];
  const ids = [];
  for (const plugin of plugins) {
    const p = plugin !== null && typeof plugin === "object" ? plugin : null;
    const models = p?.dictation !== null && typeof p?.dictation === "object" ? p.dictation.models : null;
    if (p?.state === "active" && typeof p.id === "string" && PLUGIN_ID2.test(p.id) && typeof models === "string" && models) ids.push(p.id);
  }
  return ids.slice(0, MAX_PACK_PLUGINS);
}
async function loadPackOffers(fetchImpl = (url, init) => fetch(url, init)) {
  const ids = packPluginIds(await json(fetchImpl, "/api/ui/plugins"));
  const packs = await Promise.all(ids.map(async (id) => readPackOffers(id, await json(fetchImpl, `/api/ui/plugins/${encodeURIComponent(id)}/-/dictation-models`))));
  return packs.flat();
}

// src/local-engine.ts
var LocalEngineStore = class {
  constructor(bridge, offersSource = loadPackOffers) {
    this.bridge = bridge;
    this.offersSource = offersSource;
  }
  bridge;
  offersSource;
  state = null;
  listing = null;
  listeners = /* @__PURE__ */ new Set();
  sessionListeners = /* @__PURE__ */ new Set();
  unsubscribe = null;
  loading = null;
  consentPresenter = null;
  started = null;
  offerList = [];
  visibleOffers = [];
  offersLoading = null;
  snapshot() {
    return this.state;
  }
  /** Every model of the desktop's catalog; null before the first answer, or from a desktop that cannot list. */
  models() {
    return this.listing;
  }
  /**
   * Whether a model can dictate now: the default one, or any other the
   * desktop lists as installed (it picks among them by language). Null while
   * nothing is known yet.
   */
  hasReadyModel() {
    if (!this.state) return null;
    return this.state.model.status === "ready" || (this.listing ?? []).some((entry) => entry.state.status === "ready");
  }
  /** The entries of the plugins' packs that are not in the catalog yet. */
  offers() {
    return this.visibleOffers;
  }
  /** Rereads the plugins' packs (a plugin installed or turned off since); concurrent calls share one request. */
  loadOffers() {
    this.offersLoading ??= this.offersSource().catch(() => []).then((offers) => {
      this.offersLoading = null;
      this.offerList = offers;
      this.notify();
    });
    return this.offersLoading;
  }
  /**
   * Adds a plugin's entry: the desktop reads it from the daemon and asks in
   * its own box, whose button says Download, so an accepted entry starts
   * downloading at once. Null when this desktop cannot take a plugin's model.
   */
  async proposePack(pluginId, modelId) {
    const result = await this.bridge.proposePack({ pluginId, modelId }).catch(() => ({ ok: false, code: "unavailable", message: "" }));
    if (result?.ok) {
      await this.reloadModels();
      void this.download(result.modelId);
    }
    return result;
  }
  /** What the last dictation of this window ran on, as the desktop said it; null before one. */
  lastSession() {
    return this.started;
  }
  noteStarted(session) {
    this.started = session;
    this.notify();
  }
  subscribe(listener) {
    this.listeners.add(listener);
    this.connect();
    if (!this.state) void this.refresh();
    return () => {
      this.listeners.delete(listener);
    };
  }
  onSession(listener) {
    this.sessionListeners.add(listener);
    this.connect();
    return () => {
      this.sessionListeners.delete(listener);
    };
  }
  /** Rereads the state from the desktop; concurrent calls share one request. */
  refresh() {
    this.loading ??= Promise.all([
      this.bridge.getState().catch(() => null),
      this.bridge.listModels().catch(() => null)
    ]).then(([state, listing]) => {
      this.loading = null;
      if (listing) this.listing = listing;
      if (state) this.publish(state);
      else if (listing) this.notify();
      return state;
    });
    return this.loading;
  }
  /** Rereads the catalog alone: a model joined it (an import) or left it (a deleted import). */
  async reloadModels() {
    const listing = await this.bridge.listModels().catch(() => null);
    if (!listing) return;
    this.listing = listing;
    this.notify();
  }
  /** Starts or resumes a download (the desktop resumes partial files); no id: the default model. */
  async download(modelId) {
    const model = await this.bridge.downloadModel(modelId).catch(() => null);
    if (model) this.publishModel(model);
    else await this.refresh();
  }
  /** Pause: the received bytes stay on disk for the next `download`. */
  async pause(modelId) {
    await this.bridge.cancelDownload(modelId).catch(() => false);
    await this.refresh();
  }
  /** Cancel and delete: neither a finished model nor 600 MB of partial files stay behind. */
  async remove(modelId) {
    await this.bridge.cancelDownload(modelId).catch(() => false);
    const model = await this.bridge.deleteModel(modelId).catch(() => null);
    if (model) this.publishModel(model);
    else await this.refresh();
    await this.reloadModels();
  }
  /** "Add a local model": the desktop opens its own folder picker. Null when this desktop cannot import. */
  async importModel(request) {
    const result = await this.bridge.importModel(request).catch(() => ({ ok: false, code: "io", message: "", candidates: [] }));
    if (result?.ok) await this.reloadModels();
    return result;
  }
  /** Mounted by the client half that paints the consent card. */
  presentConsentWith(presenter) {
    this.consentPresenter = presenter;
    return () => {
      if (this.consentPresenter === presenter) this.consentPresenter = null;
    };
  }
  /** Opens the consent card; false when nobody paints it (its module is off). */
  requestConsent() {
    if (!this.consentPresenter) return false;
    this.consentPresenter();
    return true;
  }
  connect() {
    if (this.unsubscribe) return;
    this.unsubscribe = this.bridge.onEvent((event) => {
      if (event.type === "model-state") {
        this.publishModel(event.state);
        return;
      }
      for (const listener of [...this.sessionListeners]) listener(event);
    });
  }
  publishModel(model) {
    const listed = this.listing?.findIndex((entry) => entry.id === model.modelId) ?? -1;
    if (this.listing && listed >= 0) {
      this.listing = this.listing.map((entry, index) => index === listed ? { ...entry, state: model } : entry);
    }
    if (this.state && this.state.model.modelId !== model.modelId) {
      if (listed >= 0) this.publish(this.state);
      return;
    }
    if (!this.state) {
      void this.refresh();
      return;
    }
    this.publish({ ...this.state, model });
  }
  publish(state) {
    this.state = state;
    this.notify();
  }
  notify() {
    const listed = new Set((this.listing ?? []).map((entry) => entry.id));
    const visible = this.offerList.filter((offer) => !listed.has(offer.id));
    if (visible.length !== this.visibleOffers.length || visible.some((offer, index) => offer !== this.visibleOffers[index])) {
      this.visibleOffers = visible;
    }
    for (const listener of [...this.listeners]) listener();
  }
};
var store = null;
function localEngine() {
  const bridge = speechBridge();
  if (!bridge) return null;
  if (store?.bridge !== bridge) {
    store = { bridge, store: new LocalEngineStore(bridge) };
    void store.store.refresh();
  }
  return store.store;
}

// src/voice-settings.ts
var VOICE_SETTINGS_KEY = "timon.dictation.local";
var DEFAULT_VOICE_SETTINGS = { language: null, interim: "auto", models: {} };
var LANGUAGE_KEY = /^(auto|[a-z]{2,3})$/;
var MODEL_ID2 = /^[a-z0-9][a-z0-9.-]{0,63}$/;
var INTERIM_CHOICES = ["auto", "live", "delayed", "final-only"];
var MAX_MODEL_CHOICES = 64;
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readVoiceSettings(raw) {
  if (!isRecord(raw) || raw.v !== 1) return DEFAULT_VOICE_SETTINGS;
  const language = typeof raw.language === "string" && LANGUAGE_KEY.test(raw.language) ? raw.language : null;
  const interim = typeof raw.interim === "string" && INTERIM_CHOICES.includes(raw.interim) ? raw.interim : "auto";
  const models = {};
  if (isRecord(raw.models)) {
    for (const [key, id] of Object.entries(raw.models).slice(0, MAX_MODEL_CHOICES)) {
      if (LANGUAGE_KEY.test(key) && typeof id === "string" && MODEL_ID2.test(id)) models[key] = id;
    }
  }
  return { language, interim, models };
}
function writeVoiceSettings(settings) {
  const clean = readVoiceSettings({ v: 1, ...settings });
  return { v: 1, ...clean, models: { ...clean.models } };
}
var listeners = /* @__PURE__ */ new Set();
var cached2 = null;
function storage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
function load() {
  const raw = storage()?.getItem(VOICE_SETTINGS_KEY);
  if (!raw) return DEFAULT_VOICE_SETTINGS;
  try {
    return readVoiceSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_VOICE_SETTINGS;
  }
}
function voiceSettings() {
  cached2 ??= load();
  return cached2;
}
function publish() {
  for (const listener of [...listeners]) listener();
}
var watching = false;
function watchOtherWindows() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== VOICE_SETTINGS_KEY) return;
    cached2 = null;
    publish();
  });
}
function subscribeVoiceSettings(listener) {
  watchOtherWindows();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function updateVoiceSettings(change) {
  const next = writeVoiceSettings(change(voiceSettings()));
  try {
    storage()?.setItem(VOICE_SETTINGS_KEY, JSON.stringify(next));
  } catch {
  }
  const { v: _version, ...settings } = next;
  cached2 = settings;
  publish();
  return settings;
}

// src/model-controls.tsx
import { createElement as createElement3, useEffect, useSyncExternalStore } from "react";

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
import { forwardRef as forwardRef2, createElement as createElement2 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/shared/src/utils.js
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
import { forwardRef, createElement } from "react";

// ../../app/node_modules/lucide-react/dist/esm/defaultAttributes.js
var defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
var Icon = forwardRef(
  ({
    color = "currentColor",
    size = 24,
    strokeWidth = 2,
    absoluteStrokeWidth,
    className = "",
    children,
    iconNode,
    ...rest
  }, ref) => {
    return createElement(
      "svg",
      {
        ref,
        ...defaultAttributes,
        width: size,
        height: size,
        stroke: color,
        strokeWidth: absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size) : strokeWidth,
        className: mergeClasses("lucide", className),
        ...rest
      },
      [
        ...iconNode.map(([tag, attrs]) => createElement(tag, attrs)),
        ...Array.isArray(children) ? children : [children]
      ]
    );
  }
);

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
var createLucideIcon = (iconName, iconNode) => {
  const Component = forwardRef2(
    ({ className, ...props }, ref) => createElement2(Icon, {
      ref,
      iconNode,
      className: mergeClasses(`lucide-${toKebabCase(iconName)}`, className),
      ...props
    })
  );
  Component.displayName = `${iconName}`;
  return Component;
};

// ../../app/node_modules/lucide-react/dist/esm/icons/loader-circle.js
var LoaderCircle = createLucideIcon("LoaderCircle", [
  ["path", { d: "M21 12a9 9 0 1 1-6.219-8.56", key: "13zald" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/mic.js
var Mic = createLucideIcon("Mic", [
  ["path", { d: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z", key: "131961" }],
  ["path", { d: "M19 10v2a7 7 0 0 1-14 0v-2", key: "1vc78b" }],
  ["line", { x1: "12", x2: "12", y1: "19", y2: "22", key: "x3vr5v" }]
]);

// src/model-controls.tsx
import { Button, getLocale, t } from "@timon/ui";
var noSubscription = () => () => {
};
var noState = () => null;
var noModels = () => null;
var noSession = () => null;
var NO_OFFERS = [];
var noOffers = () => NO_OFFERS;
function useLocalEngineState() {
  const engine = localEngine();
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.snapshot() : noState,
    noState
  );
}
function useLocalModels() {
  const engine = localEngine();
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.models() : noModels,
    noModels
  );
}
function useLocalPackOffers() {
  const engine = localEngine();
  useEffect(() => {
    void engine?.loadOffers();
  }, [engine]);
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.offers() : noOffers,
    noOffers
  );
}
function useLastSession() {
  const engine = localEngine();
  return useSyncExternalStore(
    engine ? (listener) => engine.subscribe(listener) : noSubscription,
    engine ? () => engine.lastSession() : noSession,
    noSession
  );
}
function useVoiceSettings() {
  return useSyncExternalStore(subscribeVoiceSettings, voiceSettings, voiceSettings);
}
function modelSize(view) {
  return formatBytes(view.totalBytes, getLocale());
}
function ModelStatusLine({ view }) {
  const locale = getLocale();
  const progress = { received: formatBytes(view.receivedBytes, locale), total: formatBytes(view.totalBytes, locale) };
  switch (view.phase) {
    case "loading":
      return /* @__PURE__ */ createElement3("p", { className: "text-[12px] text-muted-foreground" }, t("dictation.model.loading"));
    case "unavailable":
      return /* @__PURE__ */ createElement3("p", { className: "text-[12px] text-muted-foreground" }, t("dictation.model.unavailable"));
    case "consent":
      return null;
    case "downloading":
    case "paused":
      return /* @__PURE__ */ createElement3("div", { className: "space-y-1.5" }, /* @__PURE__ */ createElement3(
        "div",
        {
          role: "progressbar",
          "aria-label": t("dictation.model.progressLabel"),
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": view.percent,
          className: "h-1.5 overflow-hidden rounded-full bg-muted"
        },
        /* @__PURE__ */ createElement3("div", { className: "h-full rounded-full bg-primary transition-[width]", style: { width: `${view.percent}%` } })
      ), /* @__PURE__ */ createElement3("p", { className: "text-[12px] tabular-nums text-muted-foreground" }, t(view.phase === "paused" ? "dictation.model.paused" : "dictation.model.downloading", progress)));
    case "verifying":
      return /* @__PURE__ */ createElement3("p", { className: "inline-flex items-center gap-1.5 text-[12px] text-muted-foreground" }, /* @__PURE__ */ createElement3(LoaderCircle, { className: "size-3.5 animate-spin" }), " ", t("dictation.model.verifying"));
    case "ready":
      return /* @__PURE__ */ createElement3("p", { className: "text-[12px] text-muted-foreground" }, t("dictation.model.ready", { size: modelSize(view) }));
    case "error":
      return /* @__PURE__ */ createElement3("p", { role: "alert", className: "text-[12px] text-destructive" }, t(modelErrorKey(view.error ?? "io"), { size: modelSize(view) }));
  }
}
function ModelActions({
  view,
  modelId,
  downloadLabel,
  onAccept,
  onCancelled,
  onClose
}) {
  const engine = localEngine();
  if (!engine) return null;
  const download = () => {
    onAccept?.();
    void engine.download(modelId);
  };
  const cancel = () => {
    void engine.remove(modelId).then(() => onCancelled?.());
  };
  switch (view.phase) {
    case "consent":
      return /* @__PURE__ */ createElement3("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement3(Button, { size: "sm", onClick: download }, downloadLabel ?? t("dictation.model.download")), onClose ? /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "ghost", onClick: onClose }, t("dictation.model.cancel")) : null);
    case "downloading":
      return /* @__PURE__ */ createElement3("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "secondary", onClick: () => {
        void engine.pause(modelId);
      } }, t("dictation.model.pause")), /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "ghost", onClick: cancel }, t("dictation.model.cancel")));
    case "paused":
      return /* @__PURE__ */ createElement3("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement3(Button, { size: "sm", onClick: download }, t("dictation.model.resume")), /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "ghost", onClick: cancel }, t("dictation.model.cancel")));
    case "error":
      return /* @__PURE__ */ createElement3("div", { className: "flex flex-wrap gap-2" }, /* @__PURE__ */ createElement3(Button, { size: "sm", onClick: download }, t("dictation.model.retry")), /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "ghost", onClick: cancel }, t("dictation.model.cancel")));
    case "ready":
      return onClose ? /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "secondary", onClick: onClose }, t("dictation.model.close")) : null;
    case "loading":
    case "verifying":
    case "unavailable":
      return onClose ? /* @__PURE__ */ createElement3(Button, { size: "sm", variant: "ghost", onClick: onClose }, t("dictation.model.close")) : null;
  }
}

export {
  LoaderCircle,
  Mic,
  modelView,
  modelStateView,
  formatBytes,
  confirmsDownload,
  catalogLanguages,
  effectiveLanguage,
  automaticModel,
  chosenModel,
  activeModel,
  modelChoices,
  recommendedModel,
  preciseSuggestion,
  languageName,
  localEngine,
  voiceSettings,
  updateVoiceSettings,
  useLocalEngineState,
  useLocalModels,
  useLocalPackOffers,
  useLastSession,
  useVoiceSettings,
  modelSize,
  ModelStatusLine,
  ModelActions
};
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils.js:
lucide-react/dist/esm/defaultAttributes.js:
lucide-react/dist/esm/Icon.js:
lucide-react/dist/esm/createLucideIcon.js:
lucide-react/dist/esm/icons/loader-circle.js:
lucide-react/dist/esm/icons/mic.js:
lucide-react/dist/esm/lucide-react.js:
  (**
   * @license lucide-react v0.460.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   *)
*/
