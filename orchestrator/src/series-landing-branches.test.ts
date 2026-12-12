/**
 * Slice 13b: a series holds one landing record per job branch, since its
 * blocs go to several pipelines, each with a branch of its own. Every reader
 * finds its row by the branch it already knows (a task's base, a job's
 * branch), or by its pipeline for a task that names no base; a series with
 * one branch reads as before. An install from before keeps what it recorded.
 *
 * `npm test -- src/series-landing-branches.test.ts`
 */
import Database from 'better-sqlite3';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeHomeOnExit } from '../tests/helpers/test-home.js';

const home = mkdtempSync(join(tmpdir(), 'timon-series-landing-branches-'));
process.env.TIMON_HOME = home;
removeHomeOnExit(home);

// A database from before slice 13: one row per series, the issue answer and
// the latest landing in it.
{
  const legacy = new Database(join(home, 'timon.db'));
  legacy.exec(`
    CREATE TABLE series_landing (
      series_id TEXT PRIMARY KEY, resolves_issues INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      project TEXT, repo TEXT, branch TEXT, branch_kind TEXT, mode TEXT, base_ref TEXT, finish TEXT
    );
    INSERT INTO series_landing VALUES ('old-1', 1, 1, 'acme', '/repo', 'feat/old', 'new', 'branch', 'refs/heads/main', 'keep');
    INSERT INTO series_landing (series_id, resolves_issues, updated_at) VALUES ('old-2', 1, 1);
  `);
  legacy.close();
}

const { dbApi } = await import('./db.js');
const { plannedLanding } = await import('./dispatcher.js');
const { withKeptState } = await import('./integration-land.js');

test('a record from before slice 13 reads as it did', () => {
  assert.deepEqual(dbApi.getSeriesPlanLanding('old-1'), {
    project: 'acme', repo: '/repo', branch: 'feat/old', branch_kind: 'new', mode: 'branch', base_ref: 'refs/heads/main', finish: 'keep',
  });
  assert.equal(dbApi.getSeriesPlanLanding('old-1', 'feat/old')?.finish, 'keep');
  // The issue answer stays the series': it answers for any of its jobs.
  assert.equal(dbApi.seriesResolvesIssues('old-1'), true);
  assert.equal(dbApi.seriesResolvesIssues('old-1', 'feat/old'), true);
  assert.equal(dbApi.seriesResolvesIssues('old-1', 'feat/other'), true);
  assert.equal(dbApi.getSeriesPlanLanding('old-2'), undefined, 'an issue answer alone is no landing');
  assert.equal(dbApi.seriesResolvesIssues('old-2'), true);
  // A task with no base in a series planned for the whole series takes its branch.
  assert.equal(plannedLanding({ base_branch: null, series_id: 'old-1', pipeline: 'review-light' })?.branch, 'feat/old');
});

const record = (branch: string, pipeline: string | null, finish: 'merge' | 'keep', mode = 'branch') => ({
  project: 'acme', repo: '/repo', branch, branch_kind: 'new', mode, base_ref: 'refs/heads/main', finish, pipeline,
});

test('two job branches in one series: each reader finds its own', () => {
  dbApi.setSeriesPlanLanding('two', record('feat/job', 'full', 'merge'));
  dbApi.setSeriesPlanLanding('two', record('feat/job-light', 'light', 'keep', 'pr'));
  assert.deepEqual(dbApi.listSeriesPlanLandings('two').map((r) => r.branch), ['feat/job-light', 'feat/job']);
  assert.equal(dbApi.getSeriesPlanLanding('two', 'feat/job')?.finish, 'merge');
  assert.equal(dbApi.getSeriesPlanLanding('two', 'feat/job-light')?.finish, 'keep');

  // The dispatcher: by the task's base, else by its pipeline.
  assert.equal(plannedLanding({ base_branch: 'feat/job', series_id: 'two' })?.mode, 'branch');
  assert.equal(plannedLanding({ base_branch: 'feat/job-light', series_id: 'two' })?.mode, 'pr');
  assert.equal(plannedLanding({ base_branch: 'feat/elsewhere', series_id: 'two' }), null);
  assert.equal(plannedLanding({ base_branch: null, series_id: 'two', pipeline: 'light' })?.branch, 'feat/job-light');
  assert.equal(plannedLanding({ base_branch: null, series_id: 'two', pipeline: null })?.branch, 'feat/job', 'no pipeline is full');
  // A pipeline the plan gave no job branch (it works on the target) gets none.
  assert.equal(plannedLanding({ base_branch: null, series_id: 'two', pipeline: 'on-target' }), null);

  // The issue answer per branch, the series-wide one for the others.
  dbApi.setSeriesResolvesIssues('two', false);
  dbApi.setSeriesResolvesIssues('two', true, 'feat/job-light');
  assert.equal(dbApi.seriesResolvesIssues('two', 'feat/job-light'), true);
  assert.equal(dbApi.seriesResolvesIssues('two', 'feat/job'), false);
  // Recording the landing again keeps the branch's issue answer.
  dbApi.setSeriesPlanLanding('two', record('feat/job-light', 'light', 'keep', 'pr'));
  assert.equal(dbApi.seriesResolvesIssues('two', 'feat/job-light'), true);

  // The Jobs widget: each job reads its own end, and only its own tasks.
  dbApi.createTask('two-a', 'A', 'acme.main', { type: 'code', project: 'acme', seriesId: 'two', baseBranch: 'feat/job' });
  dbApi.createTask('two-b', 'B', 'acme.main', { type: 'code', project: 'acme', seriesId: 'two', baseBranch: 'feat/job-light' });
  dbApi.createTask('two-t', 'T', 'acme.main', { type: 'code', project: 'acme', seriesId: 'two', pipeline: 'on-target' });
  const [full, light] = withKeptState([
    { branch: 'feat/job', project: 'acme', series_id: 'two', state: 'branch', remote: '' },
    { branch: 'feat/job-light', project: 'acme', series_id: 'two', state: 'branch', remote: '' },
  ]);
  assert.equal(full!.finish, 'merge');
  assert.equal(full!.kept, false);
  assert.equal(light!.finish, 'keep');
  assert.equal(light!.kept, true);
  assert.equal(light!.under_way, 1, 'its own task, not the other job\'s nor the one on the target');
});
