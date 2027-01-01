/**
 * The one-shot import of `learnings.jsonl` into the database: a line that is
 * valid JSON but not an object is skipped, and a line keeps its own date
 * whether it was written as epoch milliseconds or as an ISO string.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-memory-migrate-')));
process.env.TIMON_HOME = home;

const { db, dbApi } = await import('./db.js');
const { AGENTS_DIR, agentMemoryFile } = await import('./paths.js');
const { backfillMemoryFromFiles } = await import('./memory-migrate.js');

after(() => {
  // Windows refuses to delete a database that is still open.
  try { db.close(); }
  finally { rmSync(home, { recursive: true, force: true }); }
});

/** Imports one agent's file into an empty table, and returns the date stored for each text. */
function backfill(lines: string[]): Map<string, number> {
  const file = agentMemoryFile('x.coder', 'learnings.jsonl');
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${lines.join('\n')}\n`);
    backfillMemoryFromFiles();
    return new Map(dbApi.listRawLearnings(null).map((row) => [row.text, row.ts]));
  } finally {
    db.prepare('DELETE FROM learnings').run();
    rmSync(AGENTS_DIR, { recursive: true, force: true });
  }
}

const row = (text: string, extra: Record<string, unknown> = {}) => JSON.stringify({ kind: 'pitfall', text, ...extra });

test('JSON lines that are not objects are skipped, and the lines after them are imported', () => {
  const stored = backfill(['null', '123', '"str"', 'true', '[]', '{broken', row('kept')]);
  assert.deepEqual([...stored.keys()], ['kept']);
});

test('a numeric ts is kept as epoch milliseconds, for the project activity too', () => {
  const stored = backfill([row('numeric', { ts: 1700000000000, project: 'dated' })]);
  assert.equal(stored.get('numeric'), 1700000000000);
  assert.equal(dbApi.getProjectRow('dated')?.last_activity, 1700000000000);
});

test('an ISO ts is parsed, and a missing or unusable one falls back to the import time', () => {
  const before = Date.now();
  const stored = backfill([
    row('iso', { ts: '2025-01-02T03:04:05.000Z' }),
    row('missing'),
    row('not a date', { ts: 'not a date' }),
    // JSON.stringify writes NaN as null.
    row('nan', { ts: Number.NaN }),
    // JSON.parse reads an overflowing literal as Infinity.
    '{"kind":"pitfall","text":"infinite","ts":1e999}',
  ]);
  const end = Date.now();
  assert.equal(stored.get('iso'), Date.parse('2025-01-02T03:04:05.000Z'));
  for (const text of ['missing', 'not a date', 'nan', 'infinite']) {
    const ts = stored.get(text);
    assert.ok(ts !== undefined && ts >= before && ts <= end, `${text}: ${ts}`);
  }
});
