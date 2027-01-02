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
 * Its questions (AskUserQuestion), read from its `questionRequestToElicitationParams`,
 * `elicitationResponseToQuestionAnswers` and the permission fallback beside them:
 *
 *  - a client that announces `elicitation.form` gets `elicitation/create`: one form
 *    field `q<i>` per question, `message` the questions one per line, a single choice
 *    a string with `oneOf`, a multiple one an array of `anyOf`, every field required;
 *  - only `accept` answers, and a value is kept only when it is one of the labels (a
 *    multiple answer joined with ", "); anything else is a dismissed question;
 *  - a client that does not announce it, or answers `elicitation/create` with an
 *    error, gets `session/request_permission` instead, for the first question only:
 *    an option `q0_opt_<n>` per answer, of kind `allow_once`, then `q0_skip` "Skip".
 *
 * Prompts: `state` reports `model:<id> thinking:<level>`, `calls` the configuration
 * requests received so far (JSON, in order), `dirs` the `additionalDirectories` of
 * `session/new` (JSON, `absent` when the field was left out), `capabilities` the
 * client's capabilities of `initialize` (JSON). `ask single|multi|several` asks those
 * questions and reports `answers:<JSON>` or `dismissed`; `fallback single|multi|several`
 * goes straight to the permission fallback. `plan one|three` asks for a plan review as
 * ExitPlanMode does (read from its `approval.ts`: `plan_approve` alone, or one
 * `plan_opt_<i>` per approach when there are two or more, then `plan_revise` and
 * `plan_reject_and_exit`, both `reject_once`) and reports `plan:<optionId>` or
 * `plan:cancelled`. A prompt whose first block is `/compact`
 * is the built-in command, as in 2.10.1: the turn ends at once on "Context compaction
 * started", and "Compaction completed." with the token counts comes after it, outside
 * the turn; `calls` records it with the number of blocks it came in. The command behind
 * another block goes to the model. Anything else ends the turn.
 *
 * Environment: FAKE_KIMI_RETIRED=1 drops `k3` and `k3-256k` from the account, as once
 * they are retired; FAKE_KIMI_ARGV_FILE=<path> writes the arguments, the update
 * switch and the `KIMI_CODE_HOME` the agent was started with there; FAKE_KIMI_CALLS_FILE=<path> writes the
 * configuration requests received so far there (as `calls` reports them) at each
 * `session/delete` or `session/close`; FAKE_KIMI_COMPACT=cancel|refuse|silent makes
 * `/compact` end in "Compaction cancelled.", fail to start, or never report.
 */
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';

if (process.env.FAKE_KIMI_ARGV_FILE) {
  writeFileSync(process.env.FAKE_KIMI_ARGV_FILE, JSON.stringify({
    argv: process.argv.slice(2), noAutoUpdate: process.env.KIMI_CODE_NO_AUTO_UPDATE ?? null, home: process.env.KIMI_CODE_HOME ?? null,
  }));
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

/* ── Questions ─────────────────────────────────────────────────────────── */

const DATABASE = {
  question: 'Which database should the service use?',
  header: 'Database',
  options: [{ label: 'Postgres', description: 'A server, for several writers' }, { label: 'SQLite', description: 'One file' }],
};
const CHECKS = {
  question: 'Which checks should run before each commit?',
  header: 'Checks',
  multiSelect: true,
  options: [{ label: 'Lint' }, { label: 'Tests' }, { label: 'Types' }],
};
const QUESTIONS = { single: [DATABASE], multi: [CHECKS], several: [DATABASE, CHECKS] };

let clientCapabilities = {};
let nextId = 1000;
let nextCall = 1;
const pending = new Map();

/** A request of the agent's own; resolves with the whole reply (`result` or `error`). */
function request(method, params) {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    out({ id, method, params });
  });
}

/** `questionRequestToElicitationParams`. */
function elicitationParams(sessionId, toolCallId, questions) {
  const properties = {};
  questions.forEach((q, i) => {
    const choices = q.options.map((o) => ({ const: o.label, title: o.label, ...(o.description ? { description: o.description } : {}) }));
    const title = q.header ?? q.question;
    properties[`q${i}`] = q.multiSelect
      ? { type: 'array', title, minItems: 1, items: { anyOf: choices } }
      : { type: 'string', title, oneOf: choices };
  });
  return {
    sessionId,
    toolCallId,
    mode: 'form',
    message: questions.map((q) => q.question).join('\n'),
    requestedSchema: { type: 'object', properties, required: Object.keys(properties) },
  };
}

/** `elicitationResponseToQuestionAnswers`: null = dismissed. */
function answersOf(questions, response) {
  if (response?.action !== 'accept' || !response.content) return null;
  const answers = {};
  questions.forEach((q, i) => {
    const labels = q.options.map((o) => o.label);
    const value = response.content[`q${i}`];
    const picked = (Array.isArray(value) ? value : [value]).filter((v) => labels.includes(v));
    if (picked.length) answers[q.question] = picked.join(', ');
  });
  return Object.keys(answers).length ? answers : null;
}

/** The permission fallback: the first question only. */
async function askByPermission(sessionId, toolCallId, questions) {
  const q = questions[0];
  const reply = await request('session/request_permission', {
    sessionId,
    toolCall: { toolCallId, title: 'AskUserQuestion', content: [{ type: 'content', content: { type: 'text', text: q.question } }] },
    options: [
      ...q.options.map((o, n) => ({ optionId: `q0_opt_${n}`, name: o.label, kind: 'allow_once' })),
      { optionId: 'q0_skip', name: 'Skip', kind: 'reject_once' },
    ],
  });
  const outcome = reply.result?.outcome;
  const n = outcome?.outcome === 'selected' ? /^q0_opt_(\d+)$/.exec(String(outcome.optionId))?.[1] : undefined;
  const option = n === undefined ? undefined : q.options[Number(n)];
  return option ? { [q.question]: option.label } : null;
}

/** The plans of `plan one|three`: one approach (Kimi then offers a lone Approve), or three. */
const PLAN_APPROACHES = {
  one: [],
  three: ['Patch the parser', 'Rewrite the parser', 'Wrap the parser'],
};

/** A plan review, as Kimi Code's ExitPlanMode asks for it; resolves to the option picked, or `cancelled`. */
async function reviewPlan(sessionId, approaches) {
  const reply = await request('session/request_permission', {
    sessionId,
    toolCall: {
      toolCallId: `tool-plan-${nextCall++}`,
      title: 'ExitPlanMode',
      content: [
        { type: 'content', content: { type: 'text', text: 'Plan saved to: plans/parser.md\n\n# Fix the parser\n1. Read it\n2. Change it' } },
        { type: 'content', content: { type: 'text', text: 'Requesting approval to exit plan mode' } },
      ],
    },
    options: [
      ...(approaches.length >= 2
        ? approaches.map((label, i) => ({ optionId: `plan_opt_${i}`, name: label, kind: 'allow_once' }))
        : [{ optionId: 'plan_approve', name: 'Approve', kind: 'allow_once' }]),
      { optionId: 'plan_revise', name: 'Revise', kind: 'reject_once' },
      { optionId: 'plan_reject_and_exit', name: 'Reject and Exit', kind: 'reject_once' },
    ],
  });
  const outcome = reply.result?.outcome;
  return outcome?.outcome === 'selected' ? String(outcome.optionId) : 'cancelled';
}

async function ask(sessionId, how, questions) {
  const toolCallId = `tool-ask-${nextCall++}`;
  if (how === 'ask' && clientCapabilities?.elicitation?.form) {
    const reply = await request('elicitation/create', elicitationParams(sessionId, toolCallId, questions));
    if (!reply.error) return answersOf(questions, reply.result);
  }
  return askByPermission(sessionId, toolCallId, questions);
}

const rl = createInterface({ input: process.stdin });
rl.on('line', (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.method === undefined && pending.has(msg.id)) {
    const resolve = pending.get(msg.id);
    pending.delete(msg.id);
    resolve(msg);
    return undefined;
  }
  const p = msg.params ?? {};
  if (ended.has(p.sessionId) && (msg.method === 'session/set_model' || msg.method === 'session/set_mode' || msg.method === 'session/set_config_option')) {
    return out({ id: msg.id, error: { code: -32602, message: `Invalid params: Unknown session: ${p.sessionId}` } });
  }
  switch (msg.method) {
    case 'initialize':
      clientCapabilities = p.clientCapabilities ?? {};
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
      const blocks = Array.isArray(p.prompt) ? p.prompt : [];
      // `leadingText`: only the first block can carry a command.
      const leading = blocks[0]?.type === 'text' ? String(blocks[0].text).trim() : '';
      if (leading === '/compact' || leading.startsWith('/compact ')) {
        calls.push(`compact blocks=${blocks.length}`);
        if (process.env.FAKE_KIMI_COMPACT === 'refuse') {
          chunk(p.sessionId, '/compact failed: nothing to compact');
          return out({ id: msg.id, result: { stopReason: 'end_turn' } });
        }
        chunk(p.sessionId, 'Context compaction started — it runs in the background and the compacted context applies once it finishes.');
        out({ id: msg.id, result: { stopReason: 'end_turn' } });
        // The outcome comes after the turn, as from Kimi's background compaction, in one chunk as Kimi sends it.
        const sessionId = p.sessionId;
        if (process.env.FAKE_KIMI_COMPACT === 'silent') return undefined;
        setTimeout(() => {
          if (process.env.FAKE_KIMI_COMPACT === 'cancel') return chunk(sessionId, 'Compaction cancelled.');
          return chunk(sessionId, 'Compaction completed.\n- Messages compacted: 3\n- Tokens before: 12,345\n- Tokens after: 1,234');
        }, 30);
        return undefined;
      }
      if (blocks.slice(1).some((b) => b.type === 'text' && String(b.text).trim().startsWith('/compact'))) {
        // Behind another block the command is a message to the model.
        chunk(p.sessionId, 'sent to the model');
        return out({ id: msg.id, result: { stopReason: 'end_turn' } });
      }
      const texts = blocks.filter((b) => b.type === 'text');
      const text = texts.length ? texts[texts.length - 1].text : '';
      if (text === 'state') chunk(p.sessionId, `model:${currentModel} thinking:${currentLevel}`);
      else if (text === 'calls') chunk(p.sessionId, JSON.stringify(calls));
      else if (text === 'dirs') chunk(p.sessionId, JSON.stringify(additionalDirectories));
      else if (text === 'capabilities') chunk(p.sessionId, JSON.stringify(clientCapabilities));
      const asked = /^(ask|fallback) (single|multi|several)$/.exec(text);
      if (asked) {
        void ask(p.sessionId, asked[1], QUESTIONS[asked[2]]).then((answers) => {
          chunk(p.sessionId, answers ? `answers:${JSON.stringify(answers)}` : 'dismissed');
          out({ id: msg.id, result: { stopReason: 'end_turn' } });
        });
        return undefined;
      }
      const planned = /^plan (one|three)$/.exec(text);
      if (planned) {
        void reviewPlan(p.sessionId, PLAN_APPROACHES[planned[1]]).then((picked) => {
          chunk(p.sessionId, `plan:${picked}`);
          out({ id: msg.id, result: { stopReason: 'end_turn' } });
        });
        return undefined;
      }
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
