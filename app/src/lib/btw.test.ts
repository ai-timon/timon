/** The side questions of a conversation: what counts as one, and what each call carries. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { announceAccount } from './account-change';
import {
  askBtw, btwPending, btwQuestion, btwThread, closeBtw, openBtw, resetBtwForTest, retryBtw, BTW_HISTORY_MAX,
} from './btw';
import { setLocale } from './i18n';

const realFetch = globalThis.fetch;
afterEach(() => { resetBtwForTest(); globalThis.fetch = realFetch; });

type Call = { url: string; body: { question: string; history?: Array<{ question: string; answer: string }> } };
/** Answers each call with `reply`, and keeps what was sent. */
function daemon(reply: (call: Call) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const call = { url, body: JSON.parse(String(init.body)) as Call['body'] };
    calls.push(call);
    return reply(call);
  }) as typeof fetch;
  return calls;
}
const settled = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });
const answers = (call: Call) => Response.json({ answer: `re: ${call.body.question}`, backend: 'claude', model: 'haiku' });

test('only /btw at the head of the message is a side question', () => {
  assert.equal(btwQuestion('/btw why this file?'), 'why this file?');
  assert.equal(btwQuestion('  /Btw\nwhy\nthis?  '), 'why\nthis?');
  assert.equal(btwQuestion('/btw'), '');
  assert.equal(btwQuestion('/btw  '), '');
  for (const text of ['/btwx why', 'and /btw why', 'btw why', '/bt', '']) assert.equal(btwQuestion(text), null, text);
});

test('a follow-up carries the answered exchanges, the newest twenty', async () => {
  const calls = daemon(answers);
  for (let i = 0; i < BTW_HISTORY_MAX + 2; i++) {
    assert.ok(askBtw('m 1', `q${i}`));
    await settled();
  }
  assert.equal(calls[0]!.url, '/api/ui/missions/m%201/aside');
  assert.deepEqual(calls[0]!.body, { question: 'q0' });
  assert.deepEqual(calls[1]!.body.history, [{ question: 'q0', answer: 're: q0' }]);
  const last = calls.at(-1)!.body.history!;
  assert.equal(last.length, BTW_HISTORY_MAX);
  assert.equal(last[0]!.question, 'q1');
  assert.deepEqual(btwThread('other').exchanges, [], 'each conversation has its own');
});

test('one question at a time, and its answer lands even when the panel was closed', async () => {
  let release!: (res: Response) => void;
  const calls = daemon(() => new Promise<Response>((resolve) => { release = resolve; }));
  assert.ok(askBtw('m1', 'first'));
  assert.equal(askBtw('m1', 'second'), false);
  assert.equal(calls.length, 1);
  closeBtw('m1');
  release(Response.json({ answer: 'late' }));
  await settled();
  assert.equal(btwThread('m1').open, false, 'an answer does not open what the person closed');
  openBtw('m1');
  assert.deepEqual(btwThread('m1').exchanges.map((e) => [e.question, e.status, e.answer]), [['first', 'answered', 'late']]);
});

test('a refusal is said in the reader\'s words, asked again in place, and never sent as history', async () => {
  setLocale('en');
  let refuse = true;
  const calls = daemon((call) => (refuse
    ? Response.json({ error: 'raw', code: 'aside_timeout' }, { status: 504 })
    : answers(call)));
  askBtw('m1', 'why?');
  await settled();
  const [failed] = btwThread('m1').exchanges;
  assert.equal(failed!.status, 'failed');
  assert.match(failed!.error!, /got no answer in time/);
  refuse = false;
  assert.ok(retryBtw('m1', failed!.id));
  await settled();
  assert.equal(calls.at(-1)!.body.history, undefined);
  assert.deepEqual(btwThread('m1').exchanges.map((e) => [e.status, e.answer, e.error]), [['answered', 're: why?', null]]);
  assert.equal(retryBtw('m1', failed!.id), false, 'nothing left to ask again');
});

test('a connection that drops, or an answer that is none, does not leave the question waiting', async () => {
  daemon(() => { throw new TypeError('network'); });
  askBtw('m1', 'a');
  await settled();
  daemon(() => new Response('<html>', { status: 200 }));
  askBtw('m1', 'b');
  await settled();
  assert.deepEqual(btwThread('m1').exchanges.map((e) => e.status), ['failed', 'failed']);
  assert.equal(btwPending(btwThread('m1')), false);
});

test('another account on this page finds nothing of them', async () => {
  daemon(answers);
  announceAccount('ana');
  askBtw('m1', 'why?');
  await settled();
  announceAccount('bo');
  assert.deepEqual(btwThread('m1').exchanges, []);
  announceAccount(null);
});
