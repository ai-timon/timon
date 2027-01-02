/** What a turn's `result` means for the person who wrote: an answer, a failure, or not the end yet. */
import '../test-home.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replyFiles, turnResult, type MissionReplySource } from './integration-replies.js';

const says = (text: string) => ({ type: 'assistant', payload: { message: { content: [{ type: 'text', text }] } } });
const result = (payload: Record<string, unknown>) => ({ type: 'result', payload });
const running = (...events: MissionReplySource['events']): MissionReplySource => ({ status: 'running', events });
const steered = result({ subtype: 'cancelled', is_error: false, result: 'half', timon_steered: true });

test('a finished turn is done, a failed one is failed', () => {
  assert.deepEqual(turnResult(running(says('hello'), result({ subtype: 'success', is_error: false }))), { text: 'hello', status: 'done', empty: false });
  assert.deepEqual(turnResult(running(result({ is_error: true, result: 'boom' }))), { text: 'boom', status: 'failed', empty: false });
  assert.deepEqual(turnResult(running(result({ is_error: false }))), { text: '(turn completed — no text output)', status: 'done', empty: true });
  assert.equal(turnResult(running(says('working'))), undefined);
});

test('a cancelled turn settles, since a stopped agent may stay alive, but never as a success', () => {
  const cancelled = { subtype: 'cancelled', is_error: false };
  assert.deepEqual(turnResult(running(result(cancelled))), { text: '(mission failed or stopped — no text output)', status: 'failed', empty: true });
  assert.deepEqual(turnResult(running(says('half'), result(cancelled))), { text: 'half', status: 'failed', empty: false });
});

test('the result of a steered turn is skipped: the answer is what the steer leads to', () => {
  assert.equal(turnResult(running(says('half'), steered)), undefined);
  assert.deepEqual(turnResult(running(says('half'), steered, says('whole'), result({ is_error: false }))), { text: 'whole', status: 'done', empty: false });
  assert.equal(turnResult({ status: 'completed', events: [says('half'), steered] })?.status, 'failed');
});

test('what the agent showed after a steer belongs to the answer', () => {
  const card = { type: 'ui_document', payload: { id: 'doc', title: 'Plan', origin: { kind: 'agent' } } };
  assert.deepEqual(replyFiles([steered, card, result({})], { cards: true })?.cards, [{ id: 'doc', title: 'Plan' }]);
  assert.equal(replyFiles([result({}), card], { cards: true }), null);
});
