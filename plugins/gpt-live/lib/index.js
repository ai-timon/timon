// src/timon.ts
var timon;
function schema(build) {
  let built = null;
  return () => (built ??= { value: build(timon.kit.z) }).value;
}
function useTimon(api) {
  timon = api;
}

// src/codex/answer.ts
function followTurnEnds(voice) {
  const onEvent = (event) => {
    if (event.kind !== "turn_complete" || event.outcome === "cancelled") return;
    try {
      voice.turnEnded(event.missionId);
    } catch {
      console.warn("[gpt-live] an answer could not be read for the voice");
    }
  };
  timon.events.on(onEvent);
}
var MAX_SPOKEN_CHARS = 1400;
var CODE = " (code shown in the chat) ";
var ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };
function plain(markdown) {
  const spans = [];
  const text = markdown.replace(/^ {0,3}(```|~~~)[^\n]*(?:\n[\s\S]*?(?:^ {0,3}\1[^\n]*$|(?![\s\S])))/gm, CODE).replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => `\0${spans.push(code) - 1}\0`).replace(/<!--[\s\S]*?-->/g, "").replace(/^ {0,3}\[[^\]]+\]:\s+\S.*$/gm, "").replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, "").replace(/\[([^\]]*)\](?:\((?:[^()]|\([^)]*\))*\)|\[[^\]]*\])/g, "$1").replace(/<((?:https?|mailto):[^>\s]+)>/g, "$1").replace(/<\/?[a-zA-Z][^>\n]*>/g, "").replace(/^[ \t]*\|?[ \t:]*-{3,}[-| \t:]*$/gm, "").replace(/^[ \t]*(?:=+|([-*_])(?:[ \t]*\1){2,})[ \t]*$/gm, "").replace(/^[ \t]*(?:>[ \t]?)+/gm, "").replace(/^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/gm, "$1").replace(/^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm, "").replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, row) => row.replace(/\|/g, " ")).replace(/(\*\*|~~)(?=\S)([\s\S]*?\S)\1/g, "$2").replace(/(?<![\p{L}\p{N}])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}])/gu, "$1").replace(/(?<![\\*])\*(?=[^\s*])([^*\n]*?[^\s*\\])\*/g, "$1").replace(/(?<![\p{L}\p{N}\\])_(?=\S)([^\n]*?\S)_(?![\p{L}\p{N}])/gu, "$1").replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, "$1").replace(/&(amp|lt|gt|quot|apos|#39|nbsp);/g, (_, name) => ENTITIES[name]);
  return text.replace(/\u0000(\d+)\u0000/g, (_, index) => spans[Number(index)] ?? "");
}
function spokenMarkdown(markdown) {
  const text = plain(markdown).replace(/\s+/g, " ").trim();
  if (text.length <= MAX_SPOKEN_CHARS) return text;
  const cut = text.slice(0, MAX_SPOKEN_CHARS);
  const sentence = cut.lastIndexOf(". ");
  return `${sentence > MAX_SPOKEN_CHARS / 2 ? cut.slice(0, sentence + 1) : cut}… (the rest is in the chat)`;
}
function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function payload(row) {
  try {
    return object(JSON.parse(row.payload));
  } catch {
    return {};
  }
}
function textBlocks(content) {
  if (typeof content === "string") return [content];
  if (!Array.isArray(content)) return [];
  return content.map(object).filter((block) => block.type === "text" && typeof block.text === "string").map((block) => block.text);
}
function turnAnswer(events, request, since) {
  const wanted = request.trim();
  let anchor = -1;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const row = events[i];
    if (row.timestamp < since) break;
    if (row.type !== "user") continue;
    const p = payload(row);
    if (p.parent_tool_use_id) continue;
    if (textBlocks(object(p.message).content).join("\n").includes(wanted)) {
      anchor = i;
      break;
    }
  }
  if (anchor < 0) return null;
  const written = [];
  for (const row of events.slice(anchor + 1)) {
    if (row.type !== "assistant" && row.type !== "result") continue;
    const p = payload(row);
    if (p.parent_tool_use_id) continue;
    if (row.type === "result") {
      if (p.timon_retry !== void 0 && p.timon_retry !== null || p.timon_steered === true) continue;
      return { text: spokenMarkdown(written.join("\n")), over: true };
    }
    written.push(...textBlocks(object(p.message).content).filter((text) => text.trim() !== ""));
  }
  return { text: spokenMarkdown(written.join("\n")), over: false };
}

// src/codex/calls.ts
import { randomUUID as randomUUID2 } from "node:crypto";

// src/codex/app-server.ts
var Message = schema((z) => z.object({
  id: z.union([z.number(), z.string()]).optional(),
  method: z.string().max(200).optional(),
  params: z.unknown().optional(),
  result: z.unknown().optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional()
}));
var MAX_LINE_CHARS = 4 * 1024 * 1024;
var KILL_AFTER_MS = 2e3;
var RpcError = class extends Error {
  constructor(rpcCode, message) {
    super(message);
    this.rpcCode = rpcCode;
    this.name = "RpcError";
  }
  rpcCode;
};
var AppServer = class {
  constructor(child, handlers) {
    this.child = child;
    this.handlers = handlers;
    this.exited = new Promise((resolve2) => {
      this.markExited = resolve2;
    });
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => this.read(chunk));
    child.stderr?.resume();
    child.stdin?.on("error", () => {
    });
    child.stdout?.on("error", () => {
    });
    child.stderr?.on("error", () => {
    });
    child.on("error", () => this.end());
    child.on("exit", () => this.end());
  }
  child;
  handlers;
  buffer = "";
  nextId = 0;
  pending = /* @__PURE__ */ new Map();
  gone = false;
  closing = false;
  killTimer = null;
  /** Resolves once the process has ended. */
  exited;
  markExited = () => {
  };
  request(method, params, timeoutMs) {
    if (this.gone || this.closing) return Promise.reject(new RpcError(null, "the app-server is gone"));
    const id = ++this.nextId;
    return new Promise((resolve2, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new RpcError(null, `${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, { resolve: resolve2, reject, timer });
      this.write({ id, method, params });
    });
  }
  notify(method) {
    this.write({ method });
  }
  /** Ends the process and what it started. Safe to call twice. */
  close() {
    if (this.gone || this.closing) return;
    this.closing = true;
    this.failPending();
    this.child.stdin?.end();
    timon.host.stopProcessGroup(this.child, "SIGTERM");
    this.killTimer = setTimeout(() => timon.host.stopProcessGroup(this.child, "SIGKILL"), KILL_AFTER_MS);
    this.killTimer.unref();
  }
  write(message) {
    const stdin = this.child.stdin;
    if (this.gone || !stdin || !stdin.writable) return;
    stdin.write(`${JSON.stringify(message)}
`);
  }
  read(chunk) {
    this.buffer += chunk;
    for (let at = this.buffer.indexOf("\n"); at >= 0; at = this.buffer.indexOf("\n")) {
      const line = this.buffer.slice(0, at);
      this.buffer = this.buffer.slice(at + 1);
      this.receive(line);
    }
    if (this.buffer.length > MAX_LINE_CHARS) {
      this.buffer = "";
      this.close();
    }
  }
  receive(line) {
    let raw;
    try {
      raw = JSON.parse(line);
    } catch {
      return;
    }
    const parsed = Message().safeParse(raw);
    if (!parsed.success) return;
    const { id, method, params, result, error } = parsed.data;
    if (method !== void 0) {
      if (id === void 0) this.handlers.notification(method, params);
      else this.write({ id, error: { code: -32601, message: "this client does not serve requests" } });
      return;
    }
    if (typeof id !== "number") return;
    const waiting = this.pending.get(id);
    if (!waiting) return;
    this.pending.delete(id);
    clearTimeout(waiting.timer);
    if (error) waiting.reject(new RpcError(error.code, error.message));
    else waiting.resolve(result);
  }
  failPending() {
    for (const [, waiting] of this.pending) {
      clearTimeout(waiting.timer);
      waiting.reject(new RpcError(null, "the app-server is gone"));
    }
    this.pending.clear();
  }
  end() {
    if (this.gone) return;
    this.gone = true;
    if (this.killTimer) clearTimeout(this.killTimer);
    this.failPending();
    this.handlers.exit();
    this.markExited();
  }
};

// src/codex/errors.ts
var apiError = (...args) => timon.kit.apiError(...args);
var VoiceError = class extends Error {
  constructor(status, body) {
    super(body.error);
    this.status = status;
    this.body = body;
    this.name = "VoiceError";
  }
  status;
  body;
  get code() {
    return this.body.code ?? "";
  }
};
var cliMissing = () => new VoiceError(
  409,
  apiError("gpt_live_codex_cli_missing", "the Codex CLI is not installed")
);
var cliOutdated = (required) => new VoiceError(
  409,
  apiError("gpt_live_codex_cli_outdated", `the Codex CLI must be ${required} or newer`, { required })
);
var signedOut = () => new VoiceError(
  409,
  apiError("gpt_live_codex_signed_out", "Codex is not signed in with ChatGPT")
);
var noAccount = () => new VoiceError(
  409,
  apiError("gpt_live_codex_no_account", "no Codex account is usable by this user")
);
var usageLimit = () => new VoiceError(
  429,
  apiError("gpt_live_codex_usage_limit", "the ChatGPT usage limit is reached")
);
var refused = () => new VoiceError(
  502,
  apiError("gpt_live_codex_refused", "the service refused the voice session")
);
var incompatible = () => new VoiceError(
  502,
  apiError("gpt_live_codex_incompatible", "this version of the Codex CLI does not support the voice session")
);
var failed = () => new VoiceError(
  502,
  apiError("gpt_live_codex_failed", "the Codex voice session did not work")
);
var callNotFound = () => new VoiceError(
  404,
  apiError("gpt_live_codex_call_not_found", "no such voice call")
);
var expired = () => new VoiceError(
  410,
  apiError("gpt_live_codex_expired", "the page stopped asking for the call")
);
var maxDuration = () => new VoiceError(
  410,
  apiError("gpt_live_codex_max_duration", "the voice call reached its maximum length")
);
var stopped = () => new VoiceError(
  410,
  apiError("gpt_live_codex_stopped", "the Codex voice session stopped")
);

// src/codex/home.ts
import {
  chmodSync,
  copyFileSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync
} from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
var AUTH_FILE = "auth.json";
var SOURCE_MARKER = ".timon-auth-source";
var MAX_AUTH_BYTES = 1024 * 1024;
var AuthJson = schema((z) => z.object({
  auth_mode: z.string().nullable().optional(),
  tokens: z.object({ access_token: z.string().min(1) }).passthrough().nullable().optional(),
  last_refresh: z.string().nullable().optional()
}).passthrough());
function codexAuthFile(userId) {
  const dir = timon.backends.signInFolder("codex", userId) ?? resolve(process.env.CODEX_AUTH_DIR || join(homedir(), ".codex"));
  return join(dir, AUTH_FILE);
}
function readAuth(path) {
  try {
    const bytes = readFileSync(path);
    if (bytes.length === 0 || bytes.length > MAX_AUTH_BYTES) return null;
    const parsed = AuthJson().safeParse(JSON.parse(bytes.toString("utf8")));
    return parsed.success ? { bytes, json: parsed.data } : null;
  } catch {
    return null;
  }
}
function isChatGptSignIn(authFile) {
  const auth = readAuth(authFile);
  return !!auth && auth.json.auth_mode !== "apikey" && !!auth.json.tokens;
}
var CONFIG_TOML = [
  'cli_auth_credentials_store = "file"',
  'forced_login_method = "chatgpt"',
  "project_doc_max_bytes = 0",
  'web_search = "disabled"',
  'approval_policy = "never"',
  'sandbox_mode = "read-only"',
  "[agents]",
  "enabled = false",
  "[features]",
  "goals = false",
  "hooks = false",
  "computer_use = false",
  "browser_use = false",
  "browser_use_external = false",
  "browser_use_full_cdp_access = false",
  "in_app_browser = false",
  "remote_plugin = false",
  "skill_mcp_dependency_install = false",
  "tool_suggest = false",
  "daemon_auto_start = false",
  "[memories]",
  "use_memories = false",
  "generate_memories = false",
  "[history]",
  'persistence = "none"',
  ""
].join("\n");
function createVoiceHome(root, authFile) {
  const { ensurePrivateDir } = timon.host;
  ensurePrivateDir(root);
  const dir = ensurePrivateDir(join(root, randomUUID()));
  const work = join(dir, "work");
  mkdirSync(work, { mode: 448 });
  writeFileSync(join(dir, "config.toml"), CONFIG_TOML, { mode: 384 });
  const source = realpathSync(authFile);
  writeFileSync(join(dir, SOURCE_MARKER), source, { mode: 384 });
  const dest = join(dir, AUTH_FILE);
  try {
    symlinkSync(source, dest, "file");
  } catch {
    copyFileSync(source, dest);
    chmodSync(dest, 384);
  }
  return { dir, work };
}
function returnRefreshedAuth(dir) {
  let source;
  try {
    source = readFileSync(join(dir, SOURCE_MARKER), "utf8");
    const mine2 = lstatSync(join(dir, AUTH_FILE));
    if (mine2.isSymbolicLink() || !mine2.isFile()) return true;
  } catch {
    return true;
  }
  const dest = join(dir, AUTH_FILE);
  const mine = readAuth(dest);
  const theirs = readAuth(source);
  if (!mine || !theirs || mine.bytes.equals(theirs.bytes)) return true;
  const mineAt = Date.parse(mine.json.last_refresh ?? "");
  const theirsAt = Date.parse(theirs.json.last_refresh ?? "");
  const newer = Number.isFinite(mineAt) && Number.isFinite(theirsAt) ? mineAt > theirsAt : statSync(dest).mtimeMs > statSync(source).mtimeMs;
  if (!newer) return true;
  const temporary = `${source}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, mine.bytes, { mode: 384 });
    renameSync(temporary, source);
    return true;
  } catch {
    rmSync(temporary, { force: true });
    return false;
  }
}
function removeVoiceHome(dir) {
  if (!returnRefreshedAuth(dir)) {
    console.warn("[gpt-live] a refreshed Codex sign-in could not be written back, its folder is kept");
    return;
  }
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  } catch (err) {
    console.warn(`[gpt-live] could not remove a voice folder: ${err.code ?? "error"}`);
  }
}
function sweepVoiceHomes(root) {
  let names;
  try {
    names = readdirSync(root);
  } catch {
    return;
  }
  for (const name of names) removeVoiceHome(join(root, name));
}

// src/codex/notices.ts
var MAX_SDP_CHARS = 64e3;
var MAX_REQUEST_CHARS = 4e3;
var ThreadId = schema((z) => z.string().min(1).max(200));
var Id = schema((z) => z.string().min(1).max(200));
var Sdp = schema((z) => z.object({ threadId: ThreadId(), sdp: z.string().min(1).max(MAX_SDP_CHARS) }));
var Turn = schema((z) => z.object({ threadId: ThreadId(), turn: z.object({ id: Id() }) }));
var Failure = schema((z) => z.object({ threadId: ThreadId(), message: z.string() }));
var Closed = schema((z) => z.object({ threadId: ThreadId(), reason: z.string().nullable().optional() }));
var Item = schema((z) => z.object({ threadId: ThreadId(), item: z.object({ type: z.string().max(100) }).passthrough() }));
var HandoffRequest = schema((z) => z.object({ handoff_id: Id(), input_transcript: z.string().optional() }));
var AcceptedInput = schema((z) => z.object({ handoffId: Id(), input: z.string().optional() }));
var IGNORED_ITEMS = /* @__PURE__ */ new Set([
  "realtimeSessionStarted",
  "frame",
  "transcriptSegment",
  "bemItemPromoted",
  "realtimeSessionClosed",
  "sessionInputSaved"
]);
function safeType(type) {
  return type.replace(/[^\w./-]/g, "?").slice(0, 80);
}
function requestText(input) {
  const tagged = /<input>([\s\S]*?)<\/input>/.exec(input);
  const text = tagged ? tagged[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&") : input;
  return text.trim().slice(0, MAX_REQUEST_CHARS);
}
function itemNotice(method, params) {
  const parsed = Item().safeParse(params);
  if (!parsed.success) return { kind: "unknown", type: safeType(method) };
  const { threadId, item } = parsed.data;
  if (item.type === "handoff_request") {
    const handoff = HandoffRequest().safeParse(item);
    return handoff.success ? { kind: "delegation", threadId, id: handoff.data.handoff_id, request: requestText(handoff.data.input_transcript ?? "") } : { kind: "unknown", type: safeType(item.type) };
  }
  if (item.type === "turnInputAccepted") {
    const accepted = AcceptedInput().safeParse(item);
    return accepted.success ? { kind: "delegation", threadId, id: accepted.data.handoffId, request: requestText(accepted.data.input ?? "") } : { kind: "unknown", type: safeType(item.type) };
  }
  return IGNORED_ITEMS.has(item.type) ? null : { kind: "unknown", type: safeType(item.type) };
}
function readNotice(method, params) {
  switch (method) {
    case "thread/realtime/sdp": {
      const parsed = Sdp().safeParse(params);
      return parsed.success ? { kind: "sdp", ...parsed.data } : { kind: "unknown", type: safeType(method) };
    }
    case "turn/started": {
      const parsed = Turn().safeParse(params);
      return parsed.success ? { kind: "turn", threadId: parsed.data.threadId, turnId: parsed.data.turn.id } : { kind: "unknown", type: safeType(method) };
    }
    case "thread/realtime/error": {
      const parsed = Failure().safeParse(params);
      return parsed.success ? { kind: "failed", ...parsed.data } : { kind: "unknown", type: safeType(method) };
    }
    case "thread/realtime/closed": {
      const parsed = Closed().safeParse(params);
      return parsed.success ? { kind: "closed", threadId: parsed.data.threadId, reason: parsed.data.reason ?? null } : { kind: "unknown", type: safeType(method) };
    }
    case "thread/realtime/itemAdded":
    case "thread/realtime/item/completed":
      return itemNotice(method, params);
    default:
      return null;
  }
}
function classifyFailure(message, rpcCode = null) {
  if (/usage[ _-]?limit|rate[ _-]?limit|quota|\b429\b/i.test(message)) return "usage_limit";
  if (/\b40[13]\b|unauthori[sz]ed|forbidden|refused|not (?:allowed|available|eligible|enabled)/i.test(message)) return "refused";
  if (rpcCode === -32601 || rpcCode === -32602 || /unknown variant|unknown field|missing field|method not found|requires experimentalApi|unexpected argument|unknown feature/i.test(message)) {
    return "incompatible";
  }
  return "failed";
}

// src/codex/calls.ts
var MIN_CODEX_VERSION = "0.179.0";
var DISABLED_FEATURES = ["shell_tool", "unified_exec", "view_image", "apps", "plugins", "image_generation"];
var APP_SERVER_ARGS = ["app-server", ...DISABLED_FEATURES.flatMap((feature) => ["--disable", feature])];
var DEVELOPER_INSTRUCTIONS = "This thread only hosts a voice conversation. Never do any work: no tool, no command, no file. The client does the work elsewhere.";
var MAX_INITIAL_ITEMS = 128;
var MAX_INITIAL_BYTES = 24e3;
var DEFAULT_LIMITS = {
  pollWaitMs: 5e3,
  idleMs: 45e3,
  hiddenIdleMs: 10 * 6e4,
  maxCallMs: 30 * 6e4,
  sweepMs: 5e3,
  rpcMs: 2e4,
  answerMs: 3e4,
  retainMs: 6e4
};
var MAX_EXPECTED = 20;
var EXPECTED_SLACK_MS = 5e3;
function voiceEnv(source = process.env) {
  const env = timon.host.systemEnv(source);
  for (const key of Object.keys(env)) if (/^(TIMON|OPENAI|ANTHROPIC|CODEX)_/i.test(key)) delete env[key];
  return env;
}
function hostCodexLauncher() {
  return {
    async version() {
      try {
        const answer = await timon.host.getHost().execAsync("codex", ["--version"], { env: voiceEnv(), timeout: 5e3 });
        return answer.code === 0 ? answer.stdout : null;
      } catch {
        return null;
      }
    },
    // A group of its own on POSIX, so ending a call ends what the CLI started.
    spawn: (args, options) => timon.host.getHost().spawn("codex", args, {
      ...options,
      stdio: ["pipe", "pipe", "pipe"],
      detached: process.platform !== "win32"
    })
  };
}
function toInitialItems(history) {
  const kept = [];
  let budget = MAX_INITIAL_BYTES;
  for (let i = history.length - 1; i >= 0 && kept.length < MAX_INITIAL_ITEMS; i -= 1) {
    const { role, text } = history[i];
    budget -= Buffer.byteLength(text, "utf8");
    if (budget < 0) break;
    kept.unshift({ role, text });
  }
  return kept;
}
function parseCodexVersion(printed) {
  return /(\d+\.\d+\.\d+)/.exec(printed)?.[1] ?? null;
}
function olderThan(version, floor) {
  const a = version.split(".").map(Number);
  const b = floor.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  }
  return false;
}
var AccountAnswer = schema((z) => z.object({ account: z.object({ type: z.string() }).nullable() }));
var ThreadAnswer = schema((z) => z.object({ thread: z.object({ id: z.string().min(1).max(200) }) }));
var FAILURES = { usage_limit: usageLimit, refused, incompatible, failed };
function toVoiceError(error) {
  if (error instanceof VoiceError) return error;
  const message = error instanceof Error ? error.message : "";
  const kind = classifyFailure(message, error instanceof RpcError ? error.rpcCode : null);
  const said = message.split("\n")[0].slice(0, 200);
  console.warn(`[gpt-live] codex call failed (${kind})${said && !said.includes("v=0") ? `: ${said}` : ""}`);
  return FAILURES[kind]();
}
function createCodexVoice(deps) {
  const limits = { ...DEFAULT_LIMITS, ...deps.limits };
  const calls = /* @__PURE__ */ new Map();
  const byUser = /* @__PURE__ */ new Map();
  const ending = /* @__PURE__ */ new Set();
  sweepVoiceHomes(deps.homeRoot);
  async function status(userId) {
    const printed = await deps.launcher.version();
    const version = printed === null ? null : parseCodexVersion(printed);
    if (version === null) return { state: "cli_missing" };
    if (olderThan(version, MIN_CODEX_VERSION)) return { state: "cli_outdated", version };
    let authFile;
    try {
      authFile = deps.authFile(userId);
    } catch (error) {
      if (error instanceof timon.backends.BackendAccountError) return { state: "no_account" };
      throw error;
    }
    return isChatGptSignIn(authFile) ? { state: "ready", version } : { state: "signed_out" };
  }
  function wake(call) {
    for (const resolve2 of [...call.waiters]) resolve2();
  }
  function end(call, reason) {
    if (call.ended) return;
    call.ended = { error: reason?.body ?? null };
    if (byUser.get(call.userId) === call) byUser.delete(call.userId);
    call.answer?.reject(new Error("the call ended before the session answered"));
    call.answer = null;
    wake(call);
    const { server, home, threadId } = call;
    const finished = (async () => {
      if (server) {
        if (threadId) await server.request("thread/realtime/stop", { threadId }, 2e3).catch(() => {
        });
        server.close();
        await server.exited;
      }
      if (home) removeVoiceHome(home.dir);
    })();
    ending.add(finished);
    call.done = finished;
    void finished.finally(() => ending.delete(finished));
    setTimeout(() => calls.delete(call.id), limits.retainMs).unref();
  }
  function onNotification(call, method, params) {
    const notice = readNotice(method, params);
    if (!notice) return;
    if (notice.kind === "unknown") {
      if (!call.unknown.has(notice.type)) console.info(`[gpt-live] unknown codex event type ${notice.type}`);
      call.unknown.add(notice.type);
      return;
    }
    if (notice.threadId !== call.threadId || call.ended) return;
    switch (notice.kind) {
      case "sdp":
        call.answer?.resolve(notice.sdp);
        call.answer = null;
        return;
      case "turn":
        void call.server?.request("turn/interrupt", { threadId: notice.threadId, turnId: notice.turnId }, limits.rpcMs).catch(() => console.warn("[gpt-live] a codex turn could not be interrupted"));
        return;
      case "delegation": {
        if (call.delegated.has(notice.id)) return;
        call.delegated.set(notice.id, Date.now());
        call.events.push({ seq: call.events.length + 1, type: "delegation", id: notice.id, request: notice.request });
        wake(call);
        return;
      }
      case "failed":
      case "closed": {
        const said = notice.kind === "failed" ? notice.message : notice.reason ?? "";
        if (call.answer) {
          call.answer.reject(new Error(said || "the realtime session closed"));
          call.answer = null;
          return;
        }
        const kind = classifyFailure(said);
        end(call, kind === "failed" && notice.kind === "closed" ? stopped() : FAILURES[kind]());
      }
    }
  }
  async function open(call, input) {
    const state = await status(call.userId);
    switch (state.state) {
      case "cli_missing":
        throw cliMissing();
      case "cli_outdated":
        throw cliOutdated(MIN_CODEX_VERSION);
      case "no_account":
        throw noAccount();
      case "signed_out":
        throw signedOut();
      case "ready":
        break;
    }
    const abortIfEnded = () => {
      if (call.ended) throw failed();
    };
    abortIfEnded();
    call.home = createVoiceHome(deps.homeRoot, deps.authFile(call.userId));
    const server = new AppServer(
      deps.launcher.spawn(APP_SERVER_ARGS, { cwd: call.home.work, env: { ...voiceEnv(), CODEX_HOME: call.home.dir } }),
      {
        notification: (method, params) => onNotification(call, method, params),
        exit: () => end(call, stopped())
      }
    );
    call.server = server;
    const rpc = async (method, params) => {
      const answer2 = await server.request(method, params, limits.rpcMs);
      abortIfEnded();
      return answer2;
    };
    await rpc("initialize", {
      clientInfo: { name: "timon", title: "Timon", version: "1" },
      capabilities: { experimentalApi: true }
    });
    server.notify("initialized");
    const account = AccountAnswer().safeParse(await rpc("account/read", {}));
    if (!account.success) throw new RpcError(-32602, "account/read answered an unknown shape");
    if (account.data.account?.type !== "chatgpt") throw signedOut();
    const thread = ThreadAnswer().safeParse(await rpc("thread/start", {
      cwd: call.home.work,
      ephemeral: true,
      sandbox: "read-only",
      approvalPolicy: "never",
      environments: [],
      dynamicTools: [],
      developerInstructions: DEVELOPER_INSTRUCTIONS
    }));
    if (!thread.success) throw new RpcError(-32602, "thread/start answered an unknown shape");
    call.threadId = thread.data.thread.id;
    const answer = new Promise((resolve2, reject) => {
      call.answer = { resolve: resolve2, reject };
    });
    answer.catch(() => {
    });
    await rpc("thread/realtime/start", {
      threadId: call.threadId,
      outputModality: "audio",
      version: "v3",
      clientManagedHandoffs: true,
      includeStartupContext: false,
      initialItems: toInitialItems(input.history),
      prompt: input.prompt,
      transport: { type: "webrtc", sdp: input.sdp }
    });
    let timer;
    try {
      return await Promise.race([
        answer,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("no SDP answer in time")), limits.answerMs);
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  async function start(userId, input) {
    const previous = byUser.get(userId);
    if (previous) end(previous, null);
    const call = {
      id: randomUUID2(),
      userId,
      server: null,
      home: null,
      threadId: null,
      live: false,
      ended: null,
      events: [],
      delegated: /* @__PURE__ */ new Map(),
      expected: /* @__PURE__ */ new Map(),
      answered: /* @__PURE__ */ new Set(),
      hidden: false,
      waiters: /* @__PURE__ */ new Set(),
      unknown: /* @__PURE__ */ new Set(),
      lastSeen: 0,
      startedAt: 0,
      answer: null,
      done: Promise.resolve()
    };
    calls.set(call.id, call);
    byUser.set(userId, call);
    try {
      const sdp = await open(call, input);
      if (call.ended) throw new Error("the call ended while it was starting");
      call.live = true;
      call.startedAt = call.lastSeen = Date.now();
      return { callId: call.id, sdp };
    } catch (error) {
      end(call, failed());
      calls.delete(call.id);
      throw toVoiceError(error);
    }
  }
  function owned(userId, callId2) {
    const call = calls.get(callId2);
    if (!call || call.userId !== userId) throw callNotFound();
    return call;
  }
  async function poll(userId, callId2, after) {
    const call = owned(userId, callId2);
    call.lastSeen = Date.now();
    const fresh = () => call.events.filter((event) => event.seq > after);
    if (!call.ended && fresh().length === 0) {
      await new Promise((resolve2) => {
        const done = () => {
          clearTimeout(timer);
          call.waiters.delete(done);
          resolve2();
        };
        const timer = setTimeout(done, limits.pollWaitMs);
        call.waiters.add(done);
      });
    }
    return { events: fresh(), ended: call.ended };
  }
  function liveCall(userId, callId2) {
    const call = owned(userId, callId2);
    if (call.ended) throw callNotFound();
    return call;
  }
  async function push(call, text, kind) {
    if (call.ended || !call.server || !call.threadId) throw callNotFound();
    try {
      if (kind === "answer") {
        await call.server.request("thread/realtime/appendSpeech", { threadId: call.threadId, text }, limits.rpcMs);
      } else {
        await call.server.request("thread/realtime/appendText", { threadId: call.threadId, text, role: "developer" }, limits.rpcMs);
      }
    } catch (error) {
      throw toVoiceError(error);
    }
  }
  async function answerOnce(call, delegationId, text) {
    if (call.answered.has(delegationId)) return;
    call.answered.add(delegationId);
    call.expected.delete(delegationId);
    try {
      await push(call, text, "answer");
    } catch (error) {
      call.answered.delete(delegationId);
      throw error;
    }
  }
  async function speak(userId, callId2, text, kind, delegationId) {
    const call = owned(userId, callId2);
    if (kind === "answer" && delegationId !== void 0) await answerOnce(call, delegationId, text);
    else await push(call, text, kind);
  }
  function deliver(call, delegationId, expected, text) {
    console.info(`[gpt-live] answer sent to the voice by the daemon (page ${call.hidden ? "hidden" : "visible"})`);
    void answerOnce(call, delegationId, text || expected.fallback).catch(() => console.warn("[gpt-live] the voice did not take an answer"));
  }
  function expect(userId, callId2, delegationId, expected) {
    const call = liveCall(userId, callId2);
    if (call.answered.has(delegationId)) return;
    const now = Date.now();
    const since = Math.min(call.delegated.get(delegationId) ?? now, now) - EXPECTED_SLACK_MS;
    if (!call.expected.has(delegationId) && call.expected.size >= MAX_EXPECTED) {
      call.expected.delete(call.expected.keys().next().value);
    }
    call.expected.set(delegationId, { ...expected, since });
    const answer = expected.read(since);
    if (answer?.over) deliver(call, delegationId, expected, answer.text);
  }
  function turnEnded(missionId) {
    for (const call of byUser.values()) {
      if (!call.live || call.ended) continue;
      for (const [delegationId, expected] of call.expected) {
        if (expected.missionId !== missionId) continue;
        const answer = expected.read(expected.since);
        if (!answer) continue;
        deliver(call, delegationId, expected, answer.text);
        break;
      }
    }
  }
  function setHidden(userId, callId2, hidden) {
    const call = liveCall(userId, callId2);
    call.hidden = hidden;
    call.lastSeen = Date.now();
  }
  function stop(userId, callId2) {
    end(owned(userId, callId2), null);
  }
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const call of byUser.values()) {
      if (!call.live) continue;
      if (now - call.lastSeen > (call.hidden ? limits.hiddenIdleMs : limits.idleMs)) end(call, expired());
      else if (now - call.startedAt > limits.maxCallMs) end(call, maxDuration());
      else if (call.home) returnRefreshedAuth(call.home.dir);
    }
  }, limits.sweepMs);
  sweep.unref();
  const onProcessExit = () => {
    for (const call of calls.values()) call.server?.close();
  };
  process.once("exit", onProcessExit);
  async function dispose() {
    clearInterval(sweep);
    process.off("exit", onProcessExit);
    for (const call of [...byUser.values()]) end(call, stopped());
    await settled();
  }
  async function settled() {
    await Promise.all([...ending]);
  }
  return { status, start, poll, speak, expect, turnEnded, setHidden, stop, dispose, settled };
}

// src/routes.ts
var GPT_LIVE_SETTING = "TIMON_GPT_LIVE_ENABLED";
var GPT_LIVE_PACE_SETTING = "TIMON_GPT_LIVE_PACE";
var VOICE_TRANSCRIPT_EVENT = "voice_transcript";
var DEFAULT_INSTRUCTIONS = `You are the voice of Timon for the agent of the user's current mission. You speak for that agent; you are not it. Speak warmly and naturally, clearly and concisely.
The real work is done by a backend agent that runs in the user's current conversation, with the user's files, projects and memory.
Answer in the language the user speaks.

Identity policy:
- If you introduce yourself, you are the voice of Timon for this mission's agent. Never call yourself ChatGPT or present yourself as an assistant of your own.
- Do not offer to do the work yourself: writing, coding, researching or thinking a problem through is the agent's job. Offer to hand it over.
- Asked which agent, backend or model is working, answer from the facts about this mission given with this call. What they do not say, you do not know: say so.

Backchannel policy: Use light backchannels. Acknowledge naturally without competing with the user.

Interruption policy: Stop speaking when the user interrupts. Listen to what they say.

Delegation policy:
Backend tools:
- Files and code: read, search, write and change files and code in the user's projects.
- Commands: run commands, tests and builds on the user's machine.
- Projects and tasks: the state of the user's projects, missions, tasks and agents.
- Memory: the user's notes, past decisions and earlier conversations.
- Web: search the web and read pages for current facts.
- Actions: anything that changes something for the user (create, send, schedule, delete).

Delegate to the backend when:
- The request is about the user's projects, files, code, tasks, notes or memory.
- The user asks to do, change, run, create or check something.
- The answer is a fact you would have to look up or verify, or anything that may have changed recently.
- The user refers to earlier work, a previous result, or "this" project or file.
- A correction changes work already requested.

Do not delegate to the backend when:
- The user greets you, chats casually, or thanks you.
- You can answer from general knowledge that does not depend on the user's data or on recent events.
- You need a brief clarification to understand the request.
- The user asks you to repeat or rephrase a result already given.

Delegate before giving an answer that depends on backend work.
Do not guess the result while waiting.
Never say you are looking, checking or doing something unless you delegate it in the same turn: you cannot see the screen, the chat or the user's files yourself. If the user asks you to look at something, delegate.
While the backend works, say briefly that you are on it; do not fill the silence with speculation.
When its result arrives, say the essentials naturally. Code, lists and long details stay in the chat: say they are there rather than reading them aloud.
The backend also answers requests the user typed in the chat, or that came from elsewhere. Those results can reach you without you asking: say their essentials the same way.`;
var PACE_INSTRUCTIONS = {
  calm: "Speaking pace: calm. Speak slowly and evenly, with short pauses between ideas.",
  normal: "Speaking pace: natural and lively. Talk like someone alert in an everyday conversation, without drawn-out words or long pauses, and without rushing.",
  fast: "Speaking pace: fast. Talk noticeably quicker than in everyday conversation, with very short pauses, and keep every word clear."
};
var PACE_HOLDS = "Hold this pace for everything you say, all the way through, including when you read out or sum up the backend agent's answers.";
function voicePace() {
  const value = timon.settings.settingStr(GPT_LIVE_PACE_SETTING);
  return value === "calm" || value === "fast" ? value : "normal";
}
function voicePrompt(extra) {
  const base = `${DEFAULT_INSTRUCTIONS}

Asked sincerely what you yourself are, tell the truth: you are a voice provided by OpenAI through Codex.

${PACE_INSTRUCTIONS[voicePace()]} ${PACE_HOLDS}`;
  return extra ? `${base}

${extra}` : base;
}
var MAX_HISTORY_MESSAGES = 40;
var HistoryMessage = schema((z) => z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(4e3)
}));
var SessionBody = schema((z) => z.object({
  sdp: z.string().min(1).max(64e3),
  /** Optional extra context from the chat (agent name, language). */
  instructions: z.string().max(4e3).optional(),
  /** Latest text messages of the chat, oldest first, so the voice picks up
   *  the thread instead of starting blank. */
  history: z.array(HistoryMessage()).max(MAX_HISTORY_MESSAGES).optional()
}));
var TimelineMs = schema((z) => z.number().int().min(0).max(24 * 36e5));
var VoiceTranscriptBody = schema((z) => z.object({
  /** `voice` is what GPT-Live actually said aloud (its output transcript). */
  role: z.enum(["user", "voice"]),
  text: z.string().trim().min(1).max(4e3),
  startMs: TimelineMs().optional(),
  endMs: TimelineMs().optional(),
  /** Browser-minted id of the bubble already on screen, so the echo coming
   *  back through the stream does not paint it a second time. */
  clientId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional(),
  /** GPT-Live reading out an answer the agent already wrote in the thread:
   *  kept for the record, hidden from the thread so it is not shown twice. */
  relay: z.boolean().optional()
}));
var AudioRoute = schema((z) => z.enum(["default", "speakerphone", "earpiece", "wired", "bluetooth", "usb", "other"]));
var SphereReport = schema((z) => z.object({
  images: z.number().int().min(0).max(1e8),
  fps: z.number().min(0).max(1e3),
  worstMs: z.number().min(0).max(864e5),
  slowShare: z.number().min(0).max(1),
  rung: z.number().int().min(0).max(20),
  targetFps: z.number().min(0).max(1e3),
  drawMs: z.number().min(0).max(864e5),
  longTasks: z.number().int().min(0).max(1e8).nullable(),
  longTaskMs: z.number().min(0).max(864e5).nullable()
}).strict());
var PlaybackReport = schema((z) => z.object({
  when: z.enum(["anomaly", "end"]),
  /** Sent by a page still open from an older version: accepted, never required. */
  source: z.enum(["api_key", "codex"]).optional(),
  verdict: z.enum(["nothing_received", "received_not_played", "played"]),
  refusal: z.enum(["NotAllowedError", "NotSupportedError", "other"]).nullable(),
  attached: z.boolean(),
  paused: z.boolean(),
  muted: z.boolean(),
  silenced: z.boolean(),
  readyState: z.number().int().min(0).max(4),
  advancing: z.boolean(),
  trackMuted: z.boolean(),
  bytes: z.number().int().min(0).max(1e12),
  energy: z.number().min(0).max(1e9).nullable(),
  spoke: z.boolean(),
  blocked: z.boolean(),
  seconds: z.number().int().min(0).max(86400),
  mic: AudioRoute(),
  inputs: z.array(AudioRoute()).max(12),
  sink: z.enum(["default", "chosen"]),
  visibility: z.enum(["visible", "hidden"]),
  /** Null when the sphere never drew; absent from a page older than it. */
  sphere: SphereReport().nullable().optional(),
  /** What went on while the page was off screen, over all such periods. */
  hidden: z.object({
    periods: z.number().int().min(1).max(1e4),
    seconds: z.number().int().min(0).max(86400),
    /** Longest time the page ran nothing: large when the phone froze it. */
    longestGap: z.number().int().min(0).max(86400),
    /** Sound received from the network and played by the player meanwhile. */
    bytes: z.number().int().min(0).max(1e12),
    energy: z.number().min(0).max(1e9).nullable(),
    playedSeconds: z.number().int().min(0).max(86400),
    micMuted: z.boolean()
  }).strict().optional()
}).strict());
var REPORTS_PER_MINUTE = 10;
function registerRoutes(router) {
  const { apiError: apiError2 } = timon.kit;
  const { settingBool } = timon.settings;
  const { forbidden, isPersonAuth, rejectIfDenied, requireAuth, viewerFromRequest } = timon.identity;
  router.get("/api/gpt-live/status", (req, res) => {
    if (!requireAuth(req, res)) return;
    res.json({ enabled: settingBool(GPT_LIVE_SETTING), pace: voicePace() });
  });
  const reports = /* @__PURE__ */ new Map();
  router.post("/api/gpt-live/diagnostics", (req, res) => {
    if (!requireAuth(req, res)) return;
    if (!isPersonAuth(req.auth) || !req.auth.user) {
      forbidden(req, res, { kind: "account_required", reason: "a voice call is for a signed-in person" });
      return;
    }
    if (rejectIfDenied(req, res, "missions:spawn")) return;
    const parsed = PlaybackReport().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(apiError2("gpt_live_session_invalid", "not a playback report"));
      return;
    }
    const now = Date.now();
    const seen = reports.get(req.auth.user.id);
    const window = seen && now - seen.since < 6e4 ? seen : { since: now, count: 0 };
    window.count += 1;
    reports.set(req.auth.user.id, window);
    if (window.count <= REPORTS_PER_MINUTE) console.info(`[gpt-live] playback: ${JSON.stringify(parsed.data)}`);
    res.status(204).end();
  });
  router.post("/api/missions/:id/voice-transcript", (req, res) => {
    if (!requireAuth(req, res)) return;
    if (rejectIfDenied(req, res, "missions:spawn")) return;
    const mission = timon.missions.get(viewerFromRequest(req), req.params.id);
    if (!mission) {
      res.status(404).json(apiError2("mission_not_found", "mission not found"));
      return;
    }
    const parsed = VoiceTranscriptBody().safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(apiError2("gpt_live_transcript_invalid", "a role and a non-empty text (4000 characters max) are required"));
      return;
    }
    if (!settingBool(GPT_LIVE_SETTING)) {
      res.status(409).json(apiError2("gpt_live_disabled", "GPT-Live is disabled"));
      return;
    }
    const { role, text, startMs, endMs, clientId, relay } = parsed.data;
    const payload2 = {
      type: VOICE_TRANSCRIPT_EVENT,
      role,
      text,
      start_ms: startMs ?? null,
      end_ms: endMs ?? null,
      client_id: clientId ?? null,
      ...relay && role === "voice" ? { relay: true } : {}
    };
    res.status(201).json(timon.missions.record(mission.id, VOICE_TRANSCRIPT_EVENT, payload2));
  });
}

// src/codex/routes.ts
var CallId = schema((z) => z.string().uuid());
var EventsQuery = schema((z) => z.object({ after: z.coerce.number().int().min(0).max(1e6).default(0) }));
var DelegationId = schema((z) => z.string().min(1).max(200));
var SpeechBody = schema((z) => z.object({
  text: z.string().trim().min(1).max(4e3),
  kind: z.enum(["answer", "note"]),
  /** The delegation this answers: said once, whether the page or the daemon brings it. */
  delegationId: DelegationId().optional()
}));
var DelegationBody = schema((z) => z.object({
  delegationId: DelegationId(),
  missionId: z.string().min(1).max(100),
  request: z.string().trim().min(1).max(2e4),
  fallback: z.string().trim().min(1).max(500)
}).strict());
var VisibilityBody = schema((z) => z.object({ hidden: z.boolean() }).strict());
function caller(req, res) {
  const { forbidden, isPersonAuth, rejectIfDenied, requireAuth } = timon.identity;
  if (!requireAuth(req, res)) return null;
  if (!isPersonAuth(req.auth) || !req.auth.user) {
    forbidden(req, res, { kind: "account_required", reason: "a voice call is for a signed-in person" });
    return null;
  }
  if (rejectIfDenied(req, res, "missions:spawn")) return null;
  return req.auth.user.id;
}
function refuse(res, error) {
  if (error instanceof VoiceError) {
    res.status(error.status).json(error.body);
    return;
  }
  console.warn(`[gpt-live] codex route failed: ${error instanceof Error ? error.name : "error"}`);
  res.status(500).json(failed().body);
}
function callId(req, res) {
  const parsed = CallId().safeParse(req.params.id);
  if (parsed.success) return parsed.data;
  refuse(res, callNotFound());
  return null;
}
function registerCodexRoutes(router, voice) {
  const { apiError: apiError2 } = timon.kit;
  router.get("/api/gpt-live/codex/status", async (req, res) => {
    const userId = caller(req, res);
    if (!userId) return;
    try {
      res.json({ ...await voice.status(userId), required: MIN_CODEX_VERSION });
    } catch (error) {
      refuse(res, error);
    }
  });
  router.post("/api/gpt-live/codex/calls", async (req, res) => {
    const userId = caller(req, res);
    if (!userId) return;
    const parsed = SessionBody().safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(apiError2("gpt_live_session_invalid", "an SDP offer is required, with at most 40 history messages"));
      return;
    }
    if (!timon.settings.settingBool(GPT_LIVE_SETTING)) {
      res.status(409).json(apiError2("gpt_live_disabled", "GPT-Live is disabled"));
      return;
    }
    const { sdp, instructions, history = [] } = parsed.data;
    try {
      res.status(201).json(await voice.start(userId, { sdp, prompt: voicePrompt(instructions), history }));
    } catch (error) {
      refuse(res, error);
    }
  });
  router.get("/api/gpt-live/codex/calls/:id/events", async (req, res) => {
    const userId = caller(req, res);
    if (!userId) return;
    const id = callId(req, res);
    if (!id) return;
    const query = EventsQuery().safeParse(req.query);
    if (!query.success) {
      res.status(400).json(apiError2("gpt_live_session_invalid", "after must be a positive integer"));
      return;
    }
    try {
      res.json(await voice.poll(userId, id, query.data.after));
    } catch (error) {
      refuse(res, error);
    }
  });
  router.post("/api/gpt-live/codex/calls/:id/speech", async (req, res) => {
    const userId = caller(req, res);
    if (!userId) return;
    const id = callId(req, res);
    if (!id) return;
    const parsed = SpeechBody().safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(apiError2("gpt_live_session_invalid", "a text (4000 characters max) and a kind are required"));
      return;
    }
    try {
      await voice.speak(userId, id, parsed.data.text, parsed.data.kind, parsed.data.delegationId);
      res.status(204).end();
    } catch (error) {
      refuse(res, error);
    }
  });
  router.post("/api/gpt-live/codex/calls/:id/delegations", (req, res) => {
    const userId = caller(req, res);
    if (!userId) return;
    const id = callId(req, res);
    if (!id) return;
    const parsed = DelegationBody().safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(apiError2("gpt_live_session_invalid", "a delegation, its mission, its request and a fallback text are required"));
      return;
    }
    const { delegationId, missionId, request, fallback } = parsed.data;
    const viewer = timon.identity.viewerFromRequest(req);
    if (!timon.missions.get(viewer, missionId)) {
      res.status(404).json(apiError2("mission_not_found", "mission not found"));
      return;
    }
    try {
      voice.expect(userId, id, delegationId, {
        missionId,
        fallback,
        // Asked again at delivery: access may be withdrawn during a call.
        read: (since) => {
          const events = timon.missions.events(viewer, missionId);
          return events && turnAnswer(events, request, since);
        }
      });
      res.status(204).end();
    } catch (error) {
      refuse(res, error);
    }
  });
  router.post("/api/gpt-live/codex/calls/:id/visibility", (req, res) => {
    const userId = caller(req, res);
    if (!userId) return;
    const id = callId(req, res);
    if (!id) return;
    const parsed = VisibilityBody().safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(apiError2("gpt_live_session_invalid", "hidden must be a boolean"));
      return;
    }
    try {
      voice.setHidden(userId, id, parsed.data.hidden);
      res.status(204).end();
    } catch (error) {
      refuse(res, error);
    }
  });
  router.delete("/api/gpt-live/codex/calls/:id", (req, res) => {
    const userId = caller(req, res);
    if (!userId) return;
    const id = callId(req, res);
    if (!id) return;
    try {
      voice.stop(userId, id);
      res.status(204).end();
    } catch (error) {
      refuse(res, error);
    }
  });
}

// src/index.ts
function apply(ctx) {
  useTimon(ctx.timon);
  const router = ctx.timon.http.router();
  registerRoutes(router);
  const voice = createCodexVoice({
    launcher: hostCodexLauncher(),
    authFile: codexAuthFile,
    homeRoot: ctx.timon.host.homeFolder("voice-runs")
  });
  registerCodexRoutes(router, voice);
  ctx.effect(() => () => voice.dispose());
  followTurnEnds(voice);
}
export {
  apply
};
