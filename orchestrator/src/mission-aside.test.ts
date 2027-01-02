/**
 * The side question (`mission-aside.ts`): what the one-shot is handed, and that
 * the mission keeps no trace of it, whether it is answered, fails or times out.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

await import('../tests/helpers/claude-provider.js');
const { registerDialect, registerProfile } = await import('./backends/registry.js');
const { memoryDialect } = await import('../tests/helpers/example-dialects.js') as {
  memoryDialect: import('./backends/types.js').RemoteDialect;
};
const { AGENTS_DIR } = await import('./paths.js');
const { dbApi } = await import('./db.js');
const {
  ASIDE_ANSWER_MAX_CHARS, ASIDE_HISTORY_MAX_CHARS, ASIDE_TRANSCRIPT_MAX_CHARS, AsideError,
  askAside, boundedHistory, boundedTranscript, buildAsidePrompt,
} = await import('./mission-aside.js');
type AsideDeps = import('./mission-aside.js').AsideDeps;
type EventRow = import('./db.js').EventRow;

registerDialect('aside-test', 'aside-remote', memoryDialect);
registerProfile('aside-test', { id: 'aside-remote', dialect: 'aside-remote', label: 'remote', defaultModel: 'gw-1', models: [{ slug: 'gw-1', label: 'gw-1' }], env: {} });

const AGENT = 'aside.agent';
mkdirSync(join(AGENTS_DIR, AGENT), { recursive: true });
writeFileSync(join(AGENTS_DIR, AGENT, 'config.json'), JSON.stringify({ backend: 'claude', model: 'sonnet' }));

function say(id: string, role: 'user' | 'assistant', text: string): EventRow {
  return dbApi.insertEvent(id, role, { type: role, message: { role, content: [{ type: 'text', text }] } }) as EventRow;
}
function conversation(...texts: string[]) {
  const id = randomUUID();
  dbApi.createMission(id, AGENT, texts[0] ?? '', { channel: 'chat' });
  texts.forEach((text, i) => say(id, i % 2 ? 'assistant' : 'user', text));
  return dbApi.getMission(id)!;
}
const trace = (id: string) => JSON.stringify([dbApi.getMission(id), dbApi.listEvents(id)]);

type Call = { agent: string; backend: string | undefined; model: string | undefined; prompt: string; system: string | undefined; tools: unknown; timeoutMs: number | undefined };
function deps(oneShot: (call: Call) => Promise<string>, timeoutMs = 60_000): AsideDeps & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    timeoutMs: () => timeoutMs,
    live: async () => null,
    oneShot: (agent, cfg, prompt, system, tools, ms) => {
      const call = { agent, backend: cfg.backend, model: cfg.model, prompt, system, tools, timeoutMs: ms };
      calls.push(call);
      return oneShot(call);
    },
  };
}

test('the one-shot gets the conversation, the earlier exchanges and the question, on the mission\'s own LLM', async () => {
  const mission = conversation('The code word is MANGO.', 'Noted.');
  dbApi.setMissionLlmOverrides(mission.id, null, 'opus');
  const before = trace(mission.id);
  const d = deps(async () => 'MANGO');
  const out = await askAside(dbApi.getMission(mission.id)!, {
    question: 'What is the code word?', history: [{ question: 'Who is there?', answer: 'You and the agent.' }],
  }, d);
  assert.deepEqual(out, { answer: 'MANGO', backend: 'claude', model: 'opus' });
  const [call] = d.calls;
  assert.deepEqual([call!.agent, call!.backend, call!.model, call!.tools], [AGENT, 'claude', 'opus', undefined]);
  const order = ['The code word is MANGO.', 'Noted.', 'Who is there?', 'You and the agent.', 'What is the code word?'];
  const at = order.map((text) => call!.prompt.indexOf(text));
  assert.ok(at.every((pos, i) => pos >= 0 && (i === 0 || pos > at[i - 1]!)), JSON.stringify(at));
  assert.match(call!.system!, /no tool/);
  assert.ok(call!.timeoutMs! > 0 && call!.timeoutMs! <= 60_000);
  assert.equal(trace(mission.id), before, 'nothing written in the mission');
});

test('a failure and a timeout are told apart, leave no trace, and free the mission', async () => {
  const mission = conversation('Hello');
  const before = trace(mission.id);
  await assert.rejects(
    askAside(mission, { question: 'q' }, deps(async () => { throw new Error('summary failed: out of quota'); })),
    (err: unknown) => err instanceof AsideError && err.reason === 'failed' && err.message === 'out of quota',
  );
  const late = deps(({ timeoutMs }) => new Promise((_, reject) => { setTimeout(() => reject(new Error('oneShot timeout')), timeoutMs! + 5); }), 30);
  await assert.rejects(askAside(mission, { question: 'q' }, late), (err: unknown) => err instanceof AsideError && err.reason === 'timeout');
  assert.equal(trace(mission.id), before);
  assert.equal((await askAside(mission, { question: 'q' }, deps(async () => 'ok'))).answer, 'ok');
});

test('one side question at a time per mission; another mission is free', async () => {
  const [a, b] = [conversation('A'), conversation('B')];
  let release!: (text: string) => void;
  const first = askAside(a, { question: 'q' }, deps(() => new Promise((resolve) => { release = resolve; })));
  const second = deps(async () => 'never');
  await assert.rejects(askAside(a, { question: 'q' }, second), (err: unknown) => err instanceof AsideError && err.reason === 'in_progress');
  assert.deepEqual(second.calls, []);
  assert.equal((await askAside(b, { question: 'q' }, deps(async () => 'b'))).answer, 'b');
  release('a');
  assert.equal((await first).answer, 'a');
});

test('a live process that answers spares the one-shot, and only gets part of the time', async () => {
  const d = deps(async () => 'never', 40);
  const history = [{ question: 'before', answer: 'yes' }];
  const seen: unknown[] = [];
  const answered = await askAside(conversation('Hello'), { question: 'q', history }, { ...d, live: async (_id, ask) => { seen.push(ask); return ' live '; } });
  assert.equal(answered.answer, 'live');
  assert.deepEqual([seen, d.calls], [[{ question: 'q', history }], []]);

  const mute: AsideDeps['live'] = (_id, _ask, signal) => new Promise((resolve) => { signal.addEventListener('abort', () => resolve(null)); });
  const after = deps(async () => 'from the transcript', 5_000);
  // `AbortSignal.timeout` does not hold the event loop open by itself.
  const hold = setTimeout(() => {}, 10_000);
  assert.equal((await askAside(conversation('Hello'), { question: 'q' }, { ...after, timeoutMs: () => 2_000, live: mute })).answer, 'from the transcript');
  clearTimeout(hold);
  assert.ok(after.calls[0]!.timeoutMs! > 0 && after.calls[0]!.timeoutMs! <= 1_010);
});

test('a remote backend is refused before anything leaves', async () => {
  const mission = conversation('Secret plan');
  dbApi.setMissionLlmOverrides(mission.id, 'aside-remote', null);
  const d = deps(async () => 'never');
  await assert.rejects(askAside(dbApi.getMission(mission.id)!, { question: 'q' }, d), (err: unknown) => err instanceof AsideError && err.reason === 'remote_backend');
  assert.deepEqual(d.calls, []);
});

test('an answer never outgrows what a follow-up may send back', async () => {
  const out = await askAside(conversation('Hello'), { question: 'q' }, deps(async () => 'x'.repeat(ASIDE_ANSWER_MAX_CHARS + 50)));
  assert.equal(out.answer.length, ASIDE_ANSWER_MAX_CHARS);
});

test('a long conversation keeps its first message and its end, and says it was cut', () => {
  const mission = conversation('FIRST message', ...Array.from({ length: 60 }, (_, i) => `turn ${i} ${'ß'.repeat(4_000)}`), 'LAST words');
  const events = dbApi.listTranscriptEvents(mission.id);
  const cut = boundedTranscript(events);
  assert.ok(cut.length <= ASIDE_TRANSCRIPT_MAX_CHARS);
  assert.ok(cut.length > ASIDE_TRANSCRIPT_MAX_CHARS * 0.9, 'the budget is used');
  assert.ok(cut.startsWith('## User\nFIRST message'));
  assert.ok(cut.endsWith('LAST words'));
  assert.match(cut, /left out/);
  assert.doesNotMatch(cut, /turn 5 /);
  // A short one goes whole.
  assert.doesNotMatch(boundedTranscript(events.slice(0, 2)), /left out/);
});

test('a prompt carried as an argument stays under its byte ceiling, in any script, on whole characters', () => {
  const events = dbApi.listTranscriptEvents(conversation('🙂'.repeat(30_000), '漢'.repeat(60_000), 'ß'.repeat(60_000), '🙂'.repeat(30_001)).id);
  const history = Array.from({ length: 20 }, () => ({ question: '漢'.repeat(500), answer: '漢'.repeat(1_000) }));
  for (const max of [40_000, 126_000]) {
    const prompt = buildAsidePrompt(events, 'Where are we?', history, max);
    assert.ok(Buffer.byteLength(prompt, 'utf8') <= max, String(max));
    assert.ok(prompt.endsWith('Where are we?'));
    assert.match(prompt, /left out/);
    assert.equal(Buffer.from(prompt, 'utf8').toString('utf8'), prompt, 'no half character');
  }
});

test('the newest exchanges are kept when they do not all fit', () => {
  const history = Array.from({ length: 20 }, (_, i) => ({ question: `q${i}`, answer: 'x'.repeat(5_000) }));
  const kept = boundedHistory(history);
  assert.ok(kept.length > 0 && kept.length < 20);
  assert.equal(kept.at(-1)!.question, 'q19');
  assert.ok(kept.reduce((sum, e) => sum + e.question.length + e.answer.length, 0) <= ASIDE_HISTORY_MAX_CHARS);
});
