// src/index.ts
import { join as join2 } from "node:path";

// src/models.ts
import { statSync } from "node:fs";
import { mkdir, rm as rm2 } from "node:fs/promises";
import { join } from "node:path";

// src/assets.ts
var ENGINE_COMMIT = "c2e03f26442ab2e4b9e14c3919a85eede2f86d84";
var MODELS_COMMIT = "0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239";
var model = (file) => `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${MODELS_COMMIT}/models/${file}`;
var LANGUAGES = ["en", "fr"];
var SHARED = {
  engine: {
    file: "tinyasr.wasm",
    url: `https://raw.githubusercontent.com/dkaraush/tinyasr/${ENGINE_COMMIT}/web/tinyasr.wasm`,
    bytes: 885977,
    sha256: "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7"
  },
  vad: {
    file: "silero_vad.onnx.gz",
    url: model("silero_vad.onnx.gz"),
    bytes: 1936861,
    sha256: "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13"
  }
};
var MODELS = {
  en: {
    file: "en-es-it-pt.tzf.gz",
    url: model("en-es-it-pt.tzf.gz"),
    bytes: 32201841,
    sha256: "7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20"
  },
  fr: {
    file: "fr-de.tzf.gz",
    url: model("fr-de.tzf.gz"),
    bytes: 32274593,
    sha256: "bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226"
  }
};
var SERVED = { ...SHARED, ...MODELS };
function assetsOf(language) {
  return [SHARED.engine, SHARED.vad, MODELS[language]];
}

// src/download.ts
import { createHash } from "node:crypto";
import { open, rename, rm } from "node:fs/promises";
var DownloadError = class extends Error {
  constructor(code, options) {
    super(code, options);
    this.code = code;
  }
  code;
};
var STALL_MS = 6e4;
async function onDisk(write) {
  try {
    return await write();
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    throw new DownloadError(code === "ENOSPC" ? "disk-full" : "io", { cause: error });
  }
}
async function download(asset, path, signal, onBytes) {
  const part = `${path}.part`;
  const stall = new AbortController();
  let timer = setTimeout(() => stall.abort(), STALL_MS);
  const either = AbortSignal.any([signal, stall.signal]);
  const onNetwork = async (read) => {
    try {
      return await read();
    } catch (error) {
      if (signal.aborted) throw error;
      throw new DownloadError(stall.signal.aborted ? "stalled" : "network", { cause: error });
    }
  };
  try {
    const response = await onNetwork(() => fetch(asset.url, {
      signal: either,
      // The bytes as they are published: the size and the hash are of those.
      headers: { "accept-encoding": "identity" }
    }));
    if (!response.ok || !response.body) {
      void response.body?.cancel().catch(() => {
      });
      throw new DownloadError("http");
    }
    const reader = response.body.getReader();
    const hash = createHash("sha256");
    let received = 0;
    const file = await onDisk(() => open(part, "w"));
    try {
      for (; ; ) {
        const { done, value } = await onNetwork(() => reader.read());
        if (done) break;
        clearTimeout(timer);
        timer = setTimeout(() => stall.abort(), STALL_MS);
        received += value.byteLength;
        if (received > asset.bytes) throw new DownloadError("integrity");
        hash.update(value);
        await onDisk(() => file.writeFile(value));
        onBytes(value.byteLength);
      }
    } finally {
      void reader.cancel().catch(() => {
      });
      await file.close();
    }
    if (received !== asset.bytes || hash.digest("hex") !== asset.sha256) throw new DownloadError("integrity");
    signal.throwIfAborted();
    await onDisk(() => rename(part, path));
  } finally {
    clearTimeout(timer);
    await rm(part, { force: true }).catch(() => {
    });
  }
}

// src/models.ts
var sum = (assets) => assets.reduce((total, asset) => total + asset.bytes, 0);
function createModels(dir) {
  const jobs = /* @__PURE__ */ new Map();
  const errors = /* @__PURE__ */ new Map();
  let queue = Promise.resolve();
  const pathOf = (asset) => join(dir, asset.file);
  const installed = (asset) => statSync(pathOf(asset), { throwIfNoEntry: false })?.size === asset.bytes;
  const missing = (language) => assetsOf(language).filter((asset) => !installed(asset));
  async function run(language, job) {
    const { signal } = job.controller;
    try {
      const wanted = missing(language);
      job.total = sum(wanted);
      await mkdir(dir, { recursive: true });
      for (const asset of wanted) await download(asset, pathOf(asset), signal, (count) => {
        job.received += count;
      });
    } catch (error) {
      if (signal.aborted) return;
      const code = error instanceof DownloadError ? error.code : "io";
      errors.set(language, code);
      console.warn(`[tinyasr] the ${language} model could not be downloaded: ${code}`);
    } finally {
      if (jobs.get(language) === job) jobs.delete(language);
    }
  }
  function state(language) {
    const job = jobs.get(language);
    if (job) return { language, status: "downloading", receivedBytes: job.received, totalBytes: job.total, error: null };
    const left = missing(language);
    if (left.length === 0) {
      const total = sum(assetsOf(language));
      return { language, status: "ready", receivedBytes: total, totalBytes: total, error: null };
    }
    const error = errors.get(language) ?? null;
    return { language, status: error ? "error" : "absent", receivedBytes: 0, totalBytes: sum(left), error };
  }
  return {
    states: () => LANGUAGES.map(state),
    /** The path of a served file, or null while it is not there. */
    fileOf: (asset) => installed(asset) ? pathOf(asset) : null,
    /** Starts the download of a language; nothing when it is there or on its way. */
    add(language) {
      if (jobs.has(language) || missing(language).length === 0) return;
      errors.delete(language);
      const job = { controller: new AbortController(), received: 0, total: sum(missing(language)), running: null };
      jobs.set(language, job);
      queue = queue.then(() => {
        if (job.controller.signal.aborted) return;
        job.running = run(language, job);
        return job.running;
      });
    },
    /** Cancels a language's download or deletes its model, and what no other language uses. */
    async remove(language) {
      const job = jobs.get(language);
      jobs.delete(language);
      errors.delete(language);
      job?.controller.abort();
      await job?.running;
      const gone = [MODELS[language]];
      const others = LANGUAGES.filter((other) => other !== language);
      if (!others.some((other) => jobs.has(other) || installed(MODELS[other]))) gone.push(...Object.values(SHARED));
      for (const asset of gone) await rm2(pathOf(asset), { force: true, maxRetries: 5, retryDelay: 200 });
    },
    dispose() {
      for (const job of jobs.values()) job.controller.abort();
      jobs.clear();
    }
  };
}

// src/routes.ts
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream";
var WRITE = "settings:write";
function registerRoutes(ctx, models) {
  const { identity, kit } = ctx.timon;
  const router = ctx.router();
  const LanguageParam = kit.z.enum(LANGUAGES);
  const view = (req) => ({
    editable: identity.isPersonAuth(req.auth) && identity.requestHasPermission(req, WRITE),
    models: models.states()
  });
  function writable(req, res) {
    const auth = identity.requireAuth(req, res);
    if (!auth) return null;
    if (!identity.isPersonAuth(auth)) {
      identity.forbidden(req, res, { kind: "scope", reason: "only a person downloads or removes a speech model" });
      return null;
    }
    if (identity.rejectIfDenied(req, res, WRITE)) return null;
    const language = LanguageParam.safeParse(req.params.language);
    if (language.success) return language.data;
    res.status(404).json(kit.apiError("model_not_found", "no model for this language"));
    return null;
  }
  router.get("/models", (req, res) => {
    if (!identity.requireAuth(req, res)) return;
    res.json(view(req));
  });
  router.post("/models/:language", (req, res) => {
    const language = writable(req, res);
    if (!language) return;
    models.add(language);
    res.status(202).json(view(req));
  });
  router.delete("/models/:language", async (req, res) => {
    const language = writable(req, res);
    if (!language) return;
    try {
      await models.remove(language);
      res.json(view(req));
    } catch {
      res.status(500).json(kit.apiError("model_not_removed", "the model could not be deleted"));
    }
  });
  router.get("/files/:name", (req, res) => {
    if (!identity.requireAuth(req, res)) return;
    const { name } = req.params;
    const asset = Object.hasOwn(SERVED, name) ? SERVED[name] : void 0;
    const path = asset && models.fileOf(asset);
    if (!asset || !path) {
      res.status(404).json(kit.apiError("file_not_found", "this file is not downloaded"));
      return;
    }
    res.setHeader("content-type", "application/octet-stream");
    res.setHeader("content-length", asset.bytes);
    res.setHeader("x-content-type-options", "nosniff");
    pipeline(createReadStream(path), res, () => {
    });
  });
}

// src/index.ts
function apply(ctx) {
  const models = createModels(join2(ctx.timon.host.homeFolder("speech"), "tinyasr"));
  registerRoutes(ctx, models);
  ctx.effect(() => () => models.dispose());
}
export {
  apply
};
