#!/usr/bin/env node
/**
 * A scripted stand-in for `kimi acp`, Kimi Code 2.10.1, for its provider's tests
 * (`official-providers/kimi-code.test.ts`). It never reaches the network or a model.
 *
 * What it copies of the real agent, read from it (its ACP server's `config-options.ts`
 * and `setThinking`, and a probe of `initialize`, `session/new` and
 * `session/set_config_option`, no prompt):
 *
 *  - the models are a `model` config option, the thinking level a `thinking` option
 *    of category `thought_level`, the permission mode a `mode` option (and `modes`);
 *  - each model has its own levels: `low`, `high`, `max` on every model but
 *    `kimi-for-coding-highspeed`, which only has `on`. None offers `off` (they all
 *    think);
 *  - a model change keeps the level the session had, even one the new model lacks,
 *    and the `thinking` option then lists it too, after the model's own: the reply of
 *    a model change names a level the agent refuses the next moment;
 *  - a level the current model lacks is refused, -32602 "Unknown thinking value";
 *    `on` on a model with levels selects that model's default level;
 *  - a model the account no longer has is refused, -32603 "Internal error", with the
 *    reason in `data.details`, by `session/set_model` as by the config option;
 *  - `sessionCapabilities` announces `delete`, `close` and `additionalDirectories`, as
 *    2.10.1 does (the real one also announces `list`, `resume` and `fork`, which this
 *    stand-in does not implement); a deleted or closed session refuses every
 *    configuration request, -32602 "Unknown session".
 *
 * Prompts: `state` reports `model:<id> thinking:<level>`, `calls` the configuration
 * requests received so far (JSON, in order), `dirs` the `additionalDirectories` of
 * `session/new` (JSON, `absent` when the field was left out). Anything else ends the turn.
 *
 * Environment: FAKE_KIMI_RETIRED=1 drops `k3` and `k3-256k` from the account, as once
 * they are retired; FAKE_KIMI_ARGV_FILE=<path> writes the arguments and the update
 * switch the agent was started with there; FAKE_KIMI_CALLS_FILE=<path> writes the
 * configuration requests received so far there (as `calls` reports them) at each
 * `session/delete` or `session/close`.
 */
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';

if (process.env.FAKE_KIMI_ARGV_FILE) {
  writeFileSync(process.env.FAKE_KIMI_ARGV_FILE, JSON.stringify({ argv: process.argv.slice(2), noAutoUpdate: process.env.KIMI_CODE_NO_AUTO_UPDATE ?? null }));
}

const EFFORTS = ['low', 'high', 'max'];
const MODELS = [
  { id: 'kimi-code/kimi-for-coding', name: 'K2.8 Preview', efforts: EFFORTS, defaultEffort: 'max' },
  { id: 'kimi-code/kimi-for-coding-highspeed', name: 'K2.7 Code Highspeed' },
  { id: 'kimi-code/k3', name: 'K3 (Retiring Dec 18)', efforts: EFFORTS, defaultEffort: 'high', retired: true },
  { id: 'kimi-code/k3-256k', name: 'K3-256k (Retiring Dec 18)', efforts: EFFORTS, defaultEffort: 'high', retired: true },
  { id: 'kimi-code/k3.1-pro', name: 'K3.1 Pro', efforts: EFFORTS, defaultEffort: 'high' },
  { id: 'kimi-code/k3.1-pro-highspeed', name: 'K3.1 Pro Highspeed 2x Usage Cost', efforts: EFFORTS, defaultEffort: 'high' },
].filter((model) => !(model.retired && process.env.FAKE_KIMI_RETIRED === '1'));
const MODES = ['default', 'plan', 'auto', 'yolo'];

let currentModel = 'kimi-code/kimi-for-coding';
let currentLevel = 'max';
let currentMode = 'default';
const calls = [];
const ended = new Set();
/** The `additionalDirectories` of `session/new`, `absent` when it left the field out. */
let additionalDirectories = null;

const out = (obj) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...obj })}\n`);
const chunk = (sessionId, text) => out({
  method: 'session/update',
  params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } },
});
const levelName = (value) => `Thinking ${value.charAt(0).toUpperCase()}${value.slice(1)}`;

/** `buildSessionConfigOptions` of Kimi Code: the level held is listed even when the model lacks it. */
function configOptions() {
  const entry = MODELS.find((model) => model.id === currentModel);
  const values = entry?.efforts ?? ['on'];
  const options = values.map((value) => ({ value, name: levelName(value) }));
  if (!values.includes(currentLevel)) options.push({ value: currentLevel, name: levelName(currentLevel) });
  return [
    { type: 'select', id: 'model', name: 'Model', category: 'model', currentValue: currentModel, options: MODELS.map((model) => ({ value: model.id, name: model.name })) },
    { type: 'select', id: 'thinking', name: 'Thinking', category: 'thought_level', currentValue: currentLevel, options },
    { type: 'select', id: 'mode', name: 'Mode', category: 'mode', currentValue: currentMode, options: MODES.map((value) => ({ value, name: value })) },
  ];
}

/** `setModel`: the level the session holds is kept. */
function setModel(id) {
  if (!MODELS.some((model) => model.id === id)) {
    return { code: -32603, message: 'Internal error', data: { details: `Model "${id}" is not configured in config.toml.` } };
  }
  currentModel = id;
  return null;
}

/** `setThinking`: a level of the model, or `on` for its default one. */
function setThinking(value) {
  const entry = MODELS.find((model) => model.id === currentModel);
  const allowed = entry?.efforts ?? ['on'];
  if (allowed.includes(value)) currentLevel = value;
  else if (value === 'on' && entry?.efforts) currentLevel = entry.defaultEffort;
  else return false;
  return true;
}

const rl = createInterface({ input: process.stdin });
rl.on('line', (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const p = msg.params ?? {};
  if (ended.has(p.sessionId) && (msg.method === 'session/set_model' || msg.method === 'session/set_mode' || msg.method === 'session/set_config_option')) {
    return out({ id: msg.id, error: { code: -32602, message: `Invalid params: Unknown session: ${p.sessionId}` } });
  }
  switch (msg.method) {
    case 'initialize':
      return out({
        id: msg.id,
        result: {
          protocolVersion: 1,
          agentCapabilities: {
            loadSession: true,
            promptCapabilities: { image: true, embeddedContext: true },
            mcpCapabilities: { http: true, sse: true },
            sessionCapabilities: { close: {}, delete: {}, additionalDirectories: {} },
          },
          authMethods: [{ id: 'login', type: 'terminal', name: 'Login with Kimi account' }],
        },
      });
    case 'session/new':
      additionalDirectories = 'additionalDirectories' in p ? p.additionalDirectories : 'absent';
      return out({
        id: msg.id,
        result: {
          sessionId: 'session-kimi-code',
          configOptions: configOptions(),
          modes: { currentModeId: currentMode, availableModes: MODES.map((id) => ({ id, name: id })) },
        },
      });
    case 'session/set_model': {
      calls.push(`set_model ${p.modelId}`);
      const refused = setModel(String(p.modelId));
      return refused ? out({ id: msg.id, error: refused }) : out({ id: msg.id, result: {} });
    }
    case 'session/set_mode':
      calls.push(`set_mode ${p.modeId}`);
      if (!MODES.includes(p.modeId)) return out({ id: msg.id, error: { code: -32602, message: `Invalid params: Unknown modeId: ${p.modeId}` } });
      currentMode = p.modeId;
      return out({ id: msg.id, result: {} });
    case 'session/set_config_option': {
      calls.push(`${p.configId}=${p.value}`);
      if (p.configId === 'model') {
        const refused = setModel(String(p.value));
        if (refused) return out({ id: msg.id, error: refused });
      } else if (p.configId === 'mode') {
        if (!MODES.includes(p.value)) return out({ id: msg.id, error: { code: -32602, message: `Invalid params: Unknown modeId: ${p.value}` } });
        currentMode = p.value;
      } else if (p.configId === 'thinking') {
        if (!setThinking(String(p.value))) {
          return out({ id: msg.id, error: { code: -32602, message: `Invalid params: Unknown thinking value: ${p.value}`, data: { configId: 'thinking', value: p.value } } });
        }
      } else {
        return out({ id: msg.id, error: { code: -32602, message: `Invalid params: Unknown configId: ${p.configId}` } });
      }
      return out({ id: msg.id, result: { configOptions: configOptions() } });
    }
    case 'session/prompt': {
      const texts = (Array.isArray(p.prompt) ? p.prompt : []).filter((b) => b.type === 'text');
      const text = texts.length ? texts[texts.length - 1].text : '';
      if (text === 'state') chunk(p.sessionId, `model:${currentModel} thinking:${currentLevel}`);
      else if (text === 'calls') chunk(p.sessionId, JSON.stringify(calls));
      else if (text === 'dirs') chunk(p.sessionId, JSON.stringify(additionalDirectories));
      return out({ id: msg.id, result: { stopReason: 'end_turn' } });
    }
    case 'session/delete':
    case 'session/close':
      calls.push(`${msg.method.slice('session/'.length)} ${p.sessionId}`);
      ended.add(p.sessionId);
      if (process.env.FAKE_KIMI_CALLS_FILE) writeFileSync(process.env.FAKE_KIMI_CALLS_FILE, JSON.stringify(calls));
      return out({ id: msg.id, result: {} });
    case 'session/cancel':
      return undefined;
    default:
      if (msg.id !== undefined) out({ id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } });
      return undefined;
  }
});
rl.on('close', () => process.exit(0));
