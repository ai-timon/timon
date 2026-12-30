/** Tokens per day: every turn once, on its day and its backend, for who may read the mission, whatever happened to its events. */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTestAccount } from '../tests/helpers/accounts.js';

const { db, dbApi } = await import('./db.js');
const { purgeMissionRows } = await import('./mission-purge.js');
const { backfillUsageLedgerStep, usageByDay } = await import('./usage-ledger.js');

const DAY = 86_400_000;
const NOON = new Date().setHours(12, 0, 0, 0);
const account = (name: string, isSuperadmin = false) =>
  createTestAccount(dbApi, { email: `${name}@example.com`, name, passwordHash: 'x', isSuperadmin }).id;
const ada = account('ada');
const ben = account('ben');
const viewer = (id: string) => ({ id, isSuperadmin: false });

function mission(id: string, backend: string, owner: string): void {
  dbApi.createMission(id, 'worker', 'work', undefined, owner);
  db.prepare('UPDATE missions SET backend_override = ? WHERE id = ?').run(backend, id);
}
const insert = db.prepare('INSERT INTO events (mission_id, type, timestamp, payload) VALUES (?, ?, ?, ?)');
const turn = (id: string, at: number, input: number, output: number, extra: object = {}) =>
  insert.run(id, 'result', at, JSON.stringify({ type: 'result', usage: { input_tokens: input, output_tokens: output, cache_read_input_tokens: 1 }, ...extra }));
const cumulative = { usage_scope: 'session' };
const today = (id: string) => usageByDay(viewer(id), 7, NOON)!.at(-1)!;

mission('per-turn', 'claude@second', ada);
turn('per-turn', NOON - DAY, 100, 10);
turn('per-turn', NOON, 5, 1);
turn('per-turn', NOON, 7, 2);
mission('session', 'codex', ada);
turn('session', NOON - 20 * DAY, 9_000, 900, cumulative);
turn('session', NOON - DAY, 9_500, 950, cumulative);
turn('session', NOON, 9_600, 960, cumulative);
mission('other', 'claude', ben);
turn('other', NOON, 1_000, 1_000);

test('every turn counts once, on its day and its backend, not the last turn alone', () => {
  const days = usageByDay(viewer(ada), 7, NOON)!;
  assert.equal(days.length, 7);
  assert.equal(new Set(days.map((day) => day.date)).size, 7);
  assert.deepEqual(days.at(-1)!.backends, [
    { backend: 'claude', input: 12, output: 3, cacheRead: 2, cacheWrite: 0, turns: 2 },
    { backend: 'codex', input: 100, output: 10, cacheRead: 0, cacheWrite: 0, turns: 1 },
  ]);
  // The cumulative counter is read against a result from before the period.
  assert.deepEqual(days.at(-2)!.backends.map((one) => one.input), [100, 500]);
  assert.deepEqual([days.at(-2)!.output, days.at(-2)!.turns], [60, 2]);
  assert.deepEqual([days[0]!.output, days[0]!.backends], [0, []]);
});

test('a session counter written before its provider marked it is not added up turn after turn', () => {
  const old = account('old');
  mission('unmarked', 'codex@home', old);
  turn('unmarked', NOON - 22 * DAY, 1_000, 10);
  turn('unmarked', NOON - 21 * DAY, 1_500, 15);
  turn('unmarked', NOON, 1_600, 16, cumulative);
  const days = usageByDay(viewer(old), 30, NOON)!;
  assert.deepEqual(days.filter((day) => day.turns).map((day) => day.backends[0]!.input), [1_000, 500, 100]);
});

test('an account sees its own missions, a superadmin every one, a stranger none', () => {
  assert.equal(today(ben).output, 1_000);
  assert.equal(usageByDay({ id: 'root', isSuperadmin: true }, 1, NOON)![0]!.output, 1_014);
  assert.equal(usageByDay(viewer('nobody'), 1, NOON)![0]!.turns, 0);
});

test('a change of backend moves the next turns, and a payload that does not parse stops nothing', () => {
  mission('switched', 'codex', ben);
  turn('switched', NOON, 3, 3);
  insert.run('switched', 'backend_switch', NOON, JSON.stringify({ previous_backend: 'grok', backend: 'codex' }));
  insert.run('switched', 'result', NOON, 'not json');
  turn('switched', NOON, 4, 4, cumulative);
  assert.deepEqual(today(ben).backends.map((one) => [one.backend, one.input]), [['claude', 1_000], ['codex', 4], ['grok', 3]]);
});

test('the turns older than the table are copied, and no figure is given before the last one is in', () => {
  const before = usageByDay(viewer(ada), 7, NOON);
  db.exec(`DELETE FROM usage_ledger; UPDATE usage_ledger_backfill SET cursor = 0, upto = NULL;`);
  // A gap wide enough for more than one slice, as on a large home.
  db.prepare('UPDATE sqlite_sequence SET seq = seq + 60000000 WHERE name = ?').run('events');
  turn('other', NOON, 1, 1);
  assert.equal(usageByDay(viewer(ada), 7, NOON), null);
  while (backfillUsageLedgerStep()) { /* the timer's work */ }
  assert.deepEqual(usageByDay(viewer(ada), 7, NOON), before);
  assert.equal(today(ben).backends[0]!.input, 1_001, 'written by the trigger meanwhile, counted once');
});

test('the retention of the events takes nothing from the totals; deleting the mission does', () => {
  const before = today(ada);
  db.prepare('DELETE FROM events WHERE mission_id = ?').run('per-turn');
  assert.deepEqual(today(ada), before);
  purgeMissionRows('per-turn');
  assert.deepEqual(today(ada).backends.map((one) => one.backend), ['codex']);
});
