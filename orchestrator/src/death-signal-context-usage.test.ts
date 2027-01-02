/**
 * A permission refusal stays readable when the context snapshot lands after it.
 *
 * ACP agents (Kimi Code) send `usage_update` at turn end, and the mapper stores it
 * as a `system/context_usage` row after the turn's `result`. The death signal reads
 * the permission refusal on the mission's last event: that row must not hide it.
 *
 * `npm test -- src/death-signal-context-usage.test.ts`
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-death-signal-test-'));

const { dbApi } = await import('./db.js');

const REFUSED_RESULT = { type: 'result', subtype: 'error', is_error: true, stop_reason: 'tool_use' };
const CONTEXT_USAGE = { type: 'system', subtype: 'context_usage', context_tokens: 12_000, context_window: 262_144 };

function mission(): string {
  const id = randomUUID();
  dbApi.createMission(id, 'tester', 'work');
  return id;
}

test('a refused tool use is read as permission_denied', () => {
  const id = mission();
  dbApi.insertEvent(id, 'result', REFUSED_RESULT);
  assert.deepEqual(dbApi.detectMissionDeathSignal(id), { reason: 'permission_denied' });
});

test('a context snapshot after the refusal does not hide it', () => {
  const id = mission();
  dbApi.insertEvent(id, 'result', REFUSED_RESULT);
  dbApi.insertEvent(id, 'system', CONTEXT_USAGE);
  assert.deepEqual(dbApi.detectMissionDeathSignal(id), { reason: 'permission_denied' });
});

test('work after the refusal still means the agent recovered', () => {
  const id = mission();
  dbApi.insertEvent(id, 'result', REFUSED_RESULT);
  dbApi.insertEvent(id, 'assistant', { type: 'assistant', message: { content: [{ type: 'text', text: 'done' }] } });
  dbApi.insertEvent(id, 'system', CONTEXT_USAGE);
  assert.equal(dbApi.detectMissionDeathSignal(id), null);
});
