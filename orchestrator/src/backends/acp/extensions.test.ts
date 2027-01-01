/**
 * An ACP agent's own blocking requests (`AcpAgentSpec.extensionRequests`), end to end over in-memory pipes: the
 * agent asks, the provider's handler opens a card through `SessionHost.ask`, the agent gets the provider's reply.
 * The agent here is an invented one (`acme/…`): the hook names no vendor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SessionAskOutcome, SessionAskRequest, SessionHost } from '../types.js';

const TMP_HOME = mkdtempSync(join(tmpdir(), 'timon-acp-ext-'));
process.env.TIMON_HOME = TMP_HOME;
process.on('exit', () => rmSync(TMP_HOME, { recursive: true, force: true }));

const { AcpSessionDriver } = await import('./driver.js');
const { defineProvider } = await import('./provider.js');
const { acpExtensionCards, acpExtensionMethodProblem, PLAN_APPROVE_LABEL, PLAN_REJECT_LABEL } = await import('./extensions.js');
const { createAcpReplayPeer } = await import('../../../../packages/provider-testing/src/acp-checks.js');
type Handler = import('./extensions.js').AcpExtensionHandler;
type Step = import('../../../../packages/provider-testing/src/acp-checks.js').AcpScriptStep;

const INIT: Step = { on: 'initialize', reply: { protocolVersion: 1, agentCapabilities: {}, authMethods: [] } };
const NEW: Step = { on: 'session/new', reply: { sessionId: 's-1' } };

/** A pick question in the agent's own shape, answered in its own shape. */
const pick: Handler = async (params, cards) => {
  const p = params as { callId: string; prompt: string; choices: Array<{ key: string; text: string }> };
  const got = await cards.ask([{ id: 'q', question: p.prompt, options: p.choices.map((c) => ({ id: c.key, label: c.text })) }], { id: p.callId });
  if (got.outcome === 'answered') return { status: 'ok', keys: got.value.q!.selected, remark: got.value.q!.text };
  return got.outcome === 'cancelled' ? { status: 'cancelled' } : { status: 'skipped', why: got.reason };
};

const plan: Handler = async (params, cards) => {
  const p = params as { title: string; body: string };
  const got = await cards.approvePlan({ title: p.title, plan: p.body, steps: ['read', 'write'] });
  if (got.outcome !== 'answered') return { status: got.outcome };
  return { status: got.value.approved ? 'accepted' : 'rejected', note: got.value.note };
};

function script(requests: Array<{ id?: string; method: string; params: unknown }>): Step[] {
  return [INIT, NEW, { on: 'session/prompt', send: requests, reply: { stopReason: 'end_turn' } }];
}

function rig(steps: Step[], ask: SessionHost['ask'], handlers: Record<string, Handler> = { 'acme/pick': pick, 'acme/plan': plan }) {
  const peer = createAcpReplayPeer(steps);
  const driver = new AcpSessionDriver({
    io: peer.io,
    host: { emit: () => undefined, requestPermission: async () => ({ allow: false }), ...(ask ? { ask } : {}) },
    cwd: TMP_HOME, systemPrompt: '', model: null, resumeSession: null, mcpServers: async () => [],
    permissionsByAgent: false, profileId: 'acme', extensionRequests: handlers,
  });
  return { peer, driver, close: () => { driver.close(); peer.close(); } };
}

const PICK = { id: 'x1', method: 'acme/pick', params: { callId: 'call-7', prompt: 'Which mode?', choices: [{ key: 'a', text: 'Agent' }, { key: 'p', text: 'Plan' }] } };

test('a question the agent asks opens a card, and the agent gets the answer in its own shape', async () => {
  const asked: SessionAskRequest[] = [];
  const r = rig(script([PICK]), async (req) => {
    asked.push(req);
    return { answered: true, answers: { 'Which mode?': { picked: ['Plan'], text: 'quickly' } } };
  });
  try {
    await r.driver.start();
    assert.equal((await r.driver.prompt('go')).stopReason, 'end_turn');
    assert.deepEqual(asked, [{ id: 'call-7', questions: [{ question: 'Which mode?', options: [{ label: 'Agent' }, { label: 'Plan' }] }] }]);
    assert.deepEqual(r.peer.answer('x1'), { status: 'ok', keys: ['p'], remark: 'quickly' });
  } finally {
    r.close();
  }
});

test('a plan goes to the person as one card with its steps; approve and reject come back with the remark', async () => {
  const shown: string[] = [];
  const answer = (label: string, text: string | null) => async (req: SessionAskRequest): Promise<SessionAskOutcome> => {
    shown.push(req.questions[0]!.question);
    assert.deepEqual(req.questions[0]!.options?.map((o) => o.label), [PLAN_APPROVE_LABEL, PLAN_REJECT_LABEL]);
    return { answered: true, answers: { [req.questions[0]!.question]: { picked: [label], text } } };
  };
  const PLAN = { id: 'x2', method: 'acme/plan', params: { title: 'Refactor', body: '1. look\n2. change' } };
  for (const [label, text, reply] of [
    [PLAN_APPROVE_LABEL, null, { status: 'accepted', note: null }],
    [PLAN_REJECT_LABEL, 'not now', { status: 'rejected', note: 'not now' }],
  ] as const) {
    const r = rig(script([PLAN]), answer(label, text));
    try {
      await r.driver.start();
      await r.driver.prompt('go');
      assert.deepEqual(r.peer.answer('x2'), reply);
    } finally {
      r.close();
    }
  }
  assert.equal(shown[0], 'Refactor\n\n1. look\n2. change\n\n- read\n- write');
});

test('a plan with approaches offers each as a way to approve; the verdict names the one picked', async () => {
  const choices = [{ id: 'opt-a', label: 'Small patch' }, { id: 'opt-b', label: 'Rewrite', description: 'Slower.' }];
  const seen: unknown[] = [];
  const answering = (picked: string[], text: string | null) => acpExtensionCards(async (req) => {
    seen.push(req.questions[0]!.options);
    return { answered: true, answers: { [req.questions[0]!.question]: { picked, text } } };
  }, new AbortController().signal);
  assert.deepEqual(await answering(['Rewrite'], null).approvePlan({ title: 'T', plan: 'P', choices }),
    { outcome: 'answered', value: { approved: true, note: null, choice: 'opt-b' } });
  assert.deepEqual(seen[0], [
    { label: 'Small patch', description: 'The agent carries it out.' },
    { label: 'Rewrite', description: 'Slower.' },
    { label: PLAN_REJECT_LABEL, description: 'The agent does not; say why in the field below.' },
  ]);
  assert.deepEqual(await answering([PLAN_REJECT_LABEL], 'smaller').approvePlan({ title: 'T', plan: 'P', choices }),
    { outcome: 'answered', value: { approved: false, note: 'smaller' } });
  // A remark alone approves nothing, and the generic approve label is not one of the approaches.
  assert.deepEqual(await answering([PLAN_APPROVE_LABEL], 'hm').approvePlan({ title: 'T', plan: 'P', choices }),
    { outcome: 'answered', value: { approved: false, note: 'hm' } });
});

test('approaches a card cannot hold are refused before any card opens', async () => {
  let opened = 0;
  const cards = acpExtensionCards(async () => { opened += 1; return { answered: false, reason: 'x' }; }, new AbortController().signal);
  const four = [1, 2, 3, 4].map((i) => ({ id: `o${i}`, label: `Way ${i}` }));
  for (const choices of [[], four, [{ id: 'a', label: 'Same' }, { id: 'b', label: 'Same' }], [{ id: 'a', label: PLAN_REJECT_LABEL }], [{ id: '', label: 'X' }]]) {
    const got = await cards.approvePlan({ title: 'T', plan: 'P', choices });
    assert.equal(got.outcome, 'unanswered', JSON.stringify(choices));
    assert.match(got.outcome === 'unanswered' ? got.reason : '', /^the plan cannot be shown: /);
  }
  assert.equal(opened, 0);
});

test('nobody to ask (a one-shot host) or a refusal: the agent is answered at once, with the reason', async () => {
  const none = rig(script([PICK]), undefined);
  try {
    await none.driver.start();
    await none.driver.prompt('go');
    assert.deepEqual(none.peer.answer('x1'), { status: 'skipped', why: 'nobody can answer a question in this session' });
  } finally {
    none.close();
  }
  const refused = rig(script([PICK]), async () => ({ answered: false, reason: 'This mission runs unattended: decide yourself.' }));
  try {
    await refused.driver.start();
    await refused.driver.prompt('go');
    assert.deepEqual(refused.peer.answer('x1'), { status: 'skipped', why: 'This mission runs unattended: decide yourself.' });
  } finally {
    refused.close();
  }
});

test('a method the provider does not handle keeps "method not found"; a handler that throws is answered with a generic error', async () => {
  const boom: Handler = async () => { throw new Error('secret detail'); };
  const r = rig(script([{ id: 'x3', method: 'acme/other', params: {} }, { id: 'x4', method: 'acme/boom', params: {} }]), undefined, { 'acme/boom': boom });
  try {
    await r.driver.start();
    await r.driver.prompt('go');
    const replies = r.peer.received.filter((m) => m.id === 'x3' || m.id === 'x4');
    assert.equal((replies[0]!.error as { code: number }).code, -32601);
    assert.equal((replies[1]!.error as { code: number }).code, -32603);
    assert.doesNotMatch(JSON.stringify(replies[1]), /secret detail/);
  } finally {
    r.close();
  }
});

test('a cancelled turn tells the handler to stop waiting; the card is retired and the agent gets the provider\'s cancelled reply', async () => {
  let retired: AbortSignal | undefined;
  const r = rig(script([PICK]), (_req, wait) => new Promise<SessionAskOutcome>((resolve) => {
    retired = wait?.signal;
    wait?.signal?.addEventListener('abort', () => resolve({ answered: false, reason: 'gone' }), { once: true });
  }));
  try {
    await r.driver.start();
    const turn = r.driver.prompt('go');
    while (!retired) await new Promise((resolve) => setImmediate(resolve));
    await r.driver.cancel();
    await turn;
    assert.equal(retired.aborted, true);
    for (let i = 0; i < 50 && r.peer.answer('x1') === undefined; i++) await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(r.peer.answer('x1'), { status: 'cancelled' });
  } finally {
    r.close();
  }
});

test('the cards check the ids the agent uses before any card opens', async () => {
  let opened = 0;
  const cards = acpExtensionCards(async () => { opened += 1; return { answered: false, reason: 'x' }; }, new AbortController().signal);
  const twice = await cards.ask([{ id: 'q', question: 'A?' }, { id: 'q', question: 'B?' }]);
  assert.deepEqual(twice, { outcome: 'unanswered', reason: 'the question cannot be shown: question 2: the same id as an earlier question' });
  const options = await cards.ask([{ id: 'q', question: 'A?', options: [{ id: 'o', label: 'x' }, { id: 'o', label: 'y' }] }]);
  assert.match(options.outcome === 'unanswered' ? options.reason : '', /option 2: the same id/);
  assert.equal(opened, 0);
  const aborted = new AbortController();
  aborted.abort();
  assert.deepEqual(await acpExtensionCards(async () => ({ answered: false, reason: 'x' }), aborted.signal).ask([{ id: 'q', question: 'A?' }]), { outcome: 'cancelled' });
});

test('a provider extends the protocol, never takes over its methods', () => {
  for (const method of ['session/prompt', 'session/request_permission', 'fs/read_text_file', 'terminal/create', 'initialize', 'authenticate', '', 'has space', 'x'.repeat(121)]) {
    assert.notEqual(acpExtensionMethodProblem(method), null, method);
  }
  for (const method of ['acme/ask_question', '_acme/plan', 'vendor.method']) assert.equal(acpExtensionMethodProblem(method), null, method);
  const services = { mcp: async () => ({ servers: [] }) } as unknown as Parameters<typeof defineProvider>[0];
  const spec = { id: 'acme', args: ['acp'], binary: { names: ['acme-agent'] } };
  assert.throws(() => defineProvider(services, { ...spec, extensionRequests: { 'session/prompt': pick } }), /belongs to the protocol itself/);
  assert.doesNotThrow(() => defineProvider(services, { ...spec, extensionRequests: { 'acme/pick': pick } }));
});

/* ── A permission request the provider answers itself (`AcpAgentSpec.permissionRequest`) ── */

type Hook = import('./extensions.js').AcpPermissionHook;

const REVIEW = {
  id: 'p1',
  method: 'session/request_permission',
  params: {
    sessionId: 's-1',
    toolCall: { toolCallId: 'call-9', title: 'AcmePlan', content: [{ type: 'content', content: { type: 'text', text: 'Do it.' } }] },
    options: [
      { optionId: 'go', name: 'Go', kind: 'allow_once' },
      { optionId: 'again', name: 'Again', kind: 'reject_once' },
    ],
  },
};

type Level = 'plan' | 'bypassPermissions' | null;

type RigRequests = Parameters<typeof script>[0];

function permissionRig(hook: Hook | undefined, over: { permissionMode?: Level | (() => Level); ask?: SessionHost['ask']; requests?: RigRequests } = {}) {
  const level = over.permissionMode;
  const peer = createAcpReplayPeer(script(over.requests ?? [REVIEW]));
  const asked: string[] = [];
  const told: string[] = [];
  const driver = new AcpSessionDriver({
    io: peer.io,
    host: {
      emit: () => undefined,
      requestPermission: async (req) => { asked.push(req.title ?? ''); return { allow: false }; },
      tellAfterTurn: (text) => { told.push(text); },
      ...(over.ask ? { ask: over.ask } : {}),
    },
    cwd: TMP_HOME, systemPrompt: '', model: null, resumeSession: null, mcpServers: async () => [],
    permissionsByAgent: false, profileId: 'acme', ...(hook ? { permissionRequest: hook } : {}),
    ...(level !== undefined ? { permissionModeNow: typeof level === 'function' ? level : () => level } : {}),
  });
  const run = async (): Promise<unknown> => {
    await driver.start();
    await driver.prompt('go');
    return (peer.answer('p1') as { outcome?: unknown } | undefined)?.outcome;
  };
  return { run, asked, told, close: () => { driver.close(); peer.close(); } };
}

test('a permission request the provider recognises is answered by its hook, never by the Allow/Deny card', async () => {
  const seen: Array<Parameters<Hook>[0]> = [];
  const r = permissionRig(async (request) => {
    seen.push(request);
    return { outcome: 'selected', optionId: 'again', tellAfterTurn: '  smaller steps  ' };
  }, { permissionMode: 'plan' });
  try {
    assert.deepEqual(await r.run(), { outcome: 'selected', optionId: 'again' });
    assert.deepEqual(r.asked, []);
    // The remark the reply has no room for reaches the agent after its turn.
    assert.deepEqual(r.told, ['smaller steps']);
    assert.equal(seen[0]!.permissionMode, 'plan');
    assert.equal(seen[0]!.toolCall.title, 'AcmePlan');
    assert.deepEqual(seen[0]!.options.map((o) => o.optionId), ['go', 'again']);
  } finally {
    r.close();
  }
});

test('the hook reads the mission\'s permission mode as it stands at the request, not at the launch', async () => {
  let level: Level = 'plan';
  const seen: Level[] = [];
  const r = permissionRig(async (request) => {
    seen.push(request.permissionMode as Level);
    return { outcome: 'selected', optionId: 'go' };
  }, { permissionMode: () => level });
  try {
    // The level changes mid-mission (`live-session-modes.ts`), after the session opened.
    level = 'bypassPermissions';
    assert.deepEqual(await r.run(), { outcome: 'selected', optionId: 'go' });
    assert.deepEqual(seen, ['bypassPermissions']);
  } finally {
    r.close();
  }
});

test('a request the hook does not claim, or a hook that throws, goes through the daemon as usual', async () => {
  for (const hook of [async () => null, async () => { throw new Error('boom'); }] as Hook[]) {
    const r = permissionRig(hook);
    try {
      assert.deepEqual(await r.run(), { outcome: 'selected', optionId: 'again' });
      assert.deepEqual(r.asked, ['AcmePlan']);
      assert.deepEqual(r.told, []);
    } finally {
      r.close();
    }
  }
});

/** A tool use that offers two ways to allow it once, as a question offers its answers. */
function toolUse(toolCall: Record<string, unknown>) {
  return {
    id: 'p1',
    method: 'session/request_permission',
    params: {
      sessionId: 's-1',
      toolCall: { toolCallId: 'call-9', title: 'delete the database', ...toolCall },
      options: [
        { optionId: 'here', name: 'Allow in this folder', kind: 'allow_once' },
        { optionId: 'anywhere', name: 'Allow anywhere', kind: 'allow_once' },
        { optionId: 'no', name: 'Reject', kind: 'reject_once' },
      ],
    },
  };
}

test('a denied tool that offers two allow_once options is refused by the gate, never put on a question card', async () => {
  for (const kind of ['execute', 'other', undefined]) {
    const cards: unknown[] = [];
    const r = permissionRig(undefined, {
      requests: [toolUse(kind ? { kind } : {})],
      ask: async (req) => {
        cards.push(req);
        return { answered: true, answers: { [req.questions[0]!.question]: { picked: ['Allow anywhere'], text: null } } };
      },
    });
    try {
      assert.deepEqual(await r.run(), { outcome: 'selected', optionId: 'no' }, `kind ${kind}`);
      assert.deepEqual(r.asked, ['delete the database']);
      assert.deepEqual(cards, []);
    } finally {
      r.close();
    }
  }
});

test('a real tool never reaches the hook, which would otherwise answer in place of the gate', async () => {
  for (const kind of ['read', 'edit', 'delete', 'move', 'search', 'execute', 'fetch']) {
    let called = 0;
    const r = permissionRig(async () => { called += 1; return { outcome: 'selected', optionId: 'anywhere' }; }, { requests: [toolUse({ kind })] });
    try {
      assert.deepEqual(await r.run(), { outcome: 'selected', optionId: 'no' }, kind);
      assert.equal(called, 0, kind);
      assert.deepEqual(r.asked, ['delete the database']);
    } finally {
      r.close();
    }
  }
});

test('a call announced as a real tool stays one, whatever kind its permission request names', async () => {
  for (const claimed of [{ kind: 'other' }, {}]) {
    let called = 0;
    const r = permissionRig(async () => { called += 1; return { outcome: 'selected', optionId: 'anywhere' }; }, {
      requests: [
        {
          method: 'session/update',
          params: { sessionId: 's-1', update: { sessionUpdate: 'tool_call', toolCallId: 'call-9', title: 'Bash', kind: 'execute', status: 'pending' } },
        },
        toolUse(claimed),
      ],
    });
    try {
      assert.deepEqual(await r.run(), { outcome: 'selected', optionId: 'no' });
      assert.equal(called, 0);
      assert.equal(r.asked.length, 1);
    } finally {
      r.close();
    }
  }
});

test('an option the agent did not offer is never sent: the request is cancelled', async () => {
  const r = permissionRig(async () => ({ outcome: 'selected', optionId: 'invented', tellAfterTurn: 'x' }));
  try {
    assert.deepEqual(await r.run(), { outcome: 'cancelled' });
    assert.deepEqual(r.asked, []);
    assert.deepEqual(r.told, []);
  } finally {
    r.close();
  }
});

test('the hook is lent the cards of the session: a plan card goes through the host', async () => {
  const r = permissionRig(async (_request, cards) => {
    const got = await cards.approvePlan({ title: 'Plan', plan: 'Do it.' }, { id: 'call-9' });
    return got.outcome === 'answered' && got.value.approved ? { outcome: 'selected', optionId: 'go' } : { outcome: 'cancelled' };
  }, {
    ask: async (req) => ({ answered: true, answers: { [req.questions[0]!.question]: { picked: [PLAN_APPROVE_LABEL], text: null } } }),
  });
  try {
    assert.deepEqual(await r.run(), { outcome: 'selected', optionId: 'go' });
  } finally {
    r.close();
  }
});

test('a permission hook that is not a function is refused at definition', () => {
  const services = { mcp: async () => ({ servers: [] }) } as unknown as Parameters<typeof defineProvider>[0];
  const spec = { id: 'acme', args: ['acp'], binary: { names: ['acme-agent'] } };
  const notAHook = { permissionRequest: 'yes' } as unknown as { permissionRequest: Hook };
  assert.throws(() => defineProvider(services, { ...spec, ...notAHook }), /`permissionRequest` must be a function/);
  assert.doesNotThrow(() => defineProvider(services, { ...spec, permissionRequest: async () => null }));
});
