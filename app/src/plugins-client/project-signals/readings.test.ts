/**
 * The code index's `project.signal` line: what it reports as problems, its
 * colour, and the rule that it exists only while `@timon/grepai` runs.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Capabilities, ModuleState } from '@/lib/capabilities';
import { setLocale } from '@/lib/i18n';
import { resetSlotsForTests, slotEntries } from '@/lib/plugin-host/slots';
import { mountBundledClients } from '../mount';
import { grepaiSignalClient } from '../project-signals';
import { GREPAI_STALE_AFTER_MS, gaveUp, indexDetail, indexProblems, indexSignal, indexTone, type Watcher } from './grepai-readings';
import { lineTone } from './signal';

setLocale('en');

const cwd = { cwd_path: null, cwd_error: null, cwd_code: null } as const;

function watcher(state: Watcher['state']): Watcher {
  return { ...cwd, slug: 'acme', state, cwd: '/srv/acme', pid: null, indexed_at: null, index_age_ms: null, index_bytes: null };
}

const start = () => Promise.resolve();
const rebuild = async () => {};
const index = { start, init: start, rebuild, icons: { start: null, init: null, rebuild: null } };

test('index: a watcher stopped and an index never built, quiet on a project asleep', () => {
  assert.deepEqual(indexProblems(watcher('running'), false, index), []);
  const stopped = indexProblems(watcher('stopped'), false, index);
  assert.deepEqual(stopped.map((p) => [p.kind, p.tone, p.order]), [['watcher-stopped', 'broken', 50]]);
  assert.deepEqual(indexProblems(watcher('not-indexed'), false, index).map((p) => [p.kind, p.tone]), [['never-indexed', 'attention']]);
  assert.deepEqual(indexProblems(watcher('stopped'), true, index), []);
  assert.deepEqual(indexProblems(watcher('not-indexed'), true, index), []);
});

test('the line takes the colour its pastille had', () => {
  assert.deepEqual((['ok', 'neutral', 'warn', 'alert'] as const).map(lineTone), ['ok', 'neutral', 'attention', 'broken']);
  const stale = { ...watcher('running'), index_age_ms: GREPAI_STALE_AFTER_MS + 1 };
  assert.equal(indexTone(stale, false), 'warn');
  assert.equal(indexTone(watcher('stopped'), false), 'alert');
  assert.equal(indexTone(watcher('stopped'), true), 'neutral', 'asleep, an index left cold is expected');
});

test('a watcher the daemon gave up on says it keeps crashing, with its last error', () => {
  const supervision = { restarts: 5, retry_at: null, gave_up: true, last_error: 'Error: failed to load index' };
  const crashing = { ...watcher('stopped'), supervision };
  assert.equal(indexSignal(crashing).text, 'watcher keeps crashing, automatic restart paused');
  assert.match(indexDetail(crashing), /failed to load index/);
  assert.equal(indexSignal({ ...crashing, supervision: { ...supervision, gave_up: false, retry_at: 1 } }).text, 'watcher stopped');
  assert.equal(indexSignal(watcher('stopped')).text, 'watcher stopped', 'an older daemon sends no supervision');
});

test('a watcher the daemon gave up on offers to rebuild the index, a plain stop to restart it', () => {
  const supervision = { restarts: 5, retry_at: null, gave_up: true, last_error: 'failed to load index: unexpected EOF' };
  assert.equal(gaveUp({ ...watcher('stopped'), supervision }), true);
  assert.equal(gaveUp({ ...watcher('running'), supervision }), false);
  assert.equal(gaveUp(watcher('stopped')), false);
  const crashing = indexProblems({ ...watcher('stopped'), supervision }, false, index);
  assert.equal(crashing[0]?.action?.run, rebuild);
  assert.equal(crashing[0]?.action?.label, 'Rebuild the grepai index');
  assert.equal(crashing[0]?.bulk?.run, start, 'the band still restarts them all');
  const stopped = indexProblems(watcher('stopped'), false, index);
  assert.equal(stopped[0]?.action?.run, start);
  assert.equal(stopped[0]?.action?.label, 'Restart the grepai watcher');
});

function caps(modules: Array<Pick<ModuleState, 'id' | 'active'>>): Capabilities {
  return {
    edition: 'free', profile: 'default', capabilities: [], kernel: true, developer: { unsignedPlugins: false },
    ui: { hidden: [], home: '/' },
    modules: modules.map((m) => ({ ...m, tier: 'dev' as const, reason: null, missing: [] })),
  };
}

const lines = () => slotEntries('project.signal').map((e) => `${e.pluginId}:${e.key}`);

test('the index line is registered only while @timon/grepai runs, never on a guess', () => {
  const halves = [grepaiSignalClient];
  resetSlotsForTests();
  let dispose = mountBundledClients(caps([{ id: '@timon/grepai', active: true }]), halves);
  assert.deepEqual(lines(), ['@timon/grepai:index']);
  dispose();
  dispose = mountBundledClients(caps([{ id: '@timon/grepai', active: false }]), halves);
  assert.deepEqual(lines(), []);
  dispose();
  // Capabilities not read yet: grepai waits.
  dispose = mountBundledClients(null, halves);
  assert.deepEqual(lines(), []);
  dispose();
});
