/**
 * The bench of the comparisons whose models do the work: real repositories in
 * temporary folders, over the recording launches of `compare-models.ts`. The
 * test writes in a copy what its model would.
 */
import { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PermissionMode } from '../../src/backends/permission-models.js';

const { AGENT, PAIRS, answer, call, conversation } = await import('./compare-models.js');
const agent = await import('../../src/agent.js');
const { dbApi } = await import('../../src/db.js');
const { compareCopyName } = await import('../../src/compare-missions.js');
const { TIMON_HOME } = await import('../../src/paths.js');
const { WORKTREES_ROOT } = await import('../../src/worktree.js');

export type Changes = {
  files: { path: string; status: string; added: number | null; removed: number | null }[]; total: number; truncated: boolean;
} | null;
export type WorkComparison = {
  group: string; mode: string; message: string; code?: string; error?: string; files?: string[];
  kept: string | null; applied?: number | null; discarded?: boolean;
  candidates: { mission_id: string; backend: string; model: string; state: string; copy?: boolean; changes?: Changes }[];
};

export const ROOT = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-compare-work-')));
after(() => rmSync(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

export const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** Makes `cwd` the folder of the agent the conversations belong to, in `mode` (`null`: none set). */
export function workIn(cwd: string, mode: PermissionMode | null = 'auto'): void {
  agent.upsertAgent({
    name: AGENT,
    system_prompt: 'Test agent.',
    config: {
      backend: 'claude', cwd, skills: [], mcp_servers: ['timon'], memory_scope: 'NONE',
      ...(mode ? { permission_mode: mode } : {}), allowed_tools: ['Bash', 'Write', 'Edit'],
    },
  });
}

/** A project with a package whose dependencies are installed and ignored by git. */
export function project(): string {
  const repo = join(ROOT, randomUUID());
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'pkg', 'node_modules', 'dep'), { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.email', 't@example.test'], ['user.name', 'T'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']] as const) {
    git(repo, 'config', key, value);
  }
  writeFileSync(join(repo, '.gitignore'), 'node_modules\n*.log\n');
  writeFileSync(join(repo, 'README.md'), 'one\ntwo\n');
  writeFileSync(join(repo, 'src', 'app.txt'), 'app\n');
  writeFileSync(join(repo, 'src', 'old.txt'), 'a\nb\nc\n');
  writeFileSync(join(repo, 'pkg', 'package.json'), '{}\n');
  writeFileSync(join(repo, 'pkg', 'node_modules', 'dep', 'index.js'), 'dep\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'one');
  workIn(repo);
  return repo;
}

/** Every file and folder of the project with its bytes, and what git says of it: its history, its index, its state. */
export function snapshot(repo: string): Record<string, string> {
  const files: Record<string, string> = {
    HEAD: git(repo, 'rev-parse', 'HEAD', 'main'), branch: git(repo, 'branch', '--show-current'),
    index: git(repo, 'ls-files', '-s'), status: git(repo, 'status', '--porcelain'),
  };
  for (const entry of readdirSync(repo, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    if (path.startsWith(join(repo, '.git') + (path[repo.length] ?? '')) || entry.name === '.git') continue;
    files[path] = entry.isFile() ? readFileSync(path, 'base64') : entry.isSymbolicLink() ? `-> ${readlinkSync(path)}` : 'folder';
  }
  return files;
}

export const copyOf = (missionId: string): string => join(WORKTREES_ROOT, compareCopyName(missionId));
export const compareWork = (id: string, models: unknown = PAIRS, message = 'Rename the app.') =>
  call<WorkComparison>('POST', `/api/missions/${id}/compare`, { message, models, mode: 'work' });
export const detail = async (origin: string, group: string) =>
  (await call<WorkComparison>('GET', `/api/missions/${origin}/compare/${group}`)).json;
export const copiesLeft = (): string[] =>
  (existsSync(WORKTREES_ROOT) ? readdirSync(WORKTREES_ROOT).filter((name) => name.startsWith('compare-')) : []);
export const comparedRows = (origin: string): number => dbApi.listMissions(1000).filter((one) => one.forked_from === origin).length;
export const branches = (repo: string): string => git(repo, 'branch', '--list', 'timon/compare/*');

/** A work comparison under way: the project, the conversation, the two models at work. */
export async function underWay(models?: unknown) {
  const repo = project();
  const origin = conversation();
  const r = await compareWork(origin, models);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const ids = r.json.candidates.map((one) => one.mission_id) as [string, string];
  return { repo, origin, ids, group: r.json.group, json: r.json };
}

export const keep = (origin: string, group: string, missionId: string, as?: string | null) =>
  call<WorkComparison>('POST', `/api/missions/${origin}/compare/${group}/keep`, { mission_id: missionId }, as);
export const discard = (origin: string, group: string, as?: string | null) =>
  call<WorkComparison>('POST', `/api/missions/${origin}/compare/${group}/discard`, undefined, as);
export const thread = (origin: string) => dbApi.listEvents(origin).map(({ type, payload }) => `${type} ${payload}`);
export const put = (root: string, path: string, content: string | Buffer): void => {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), content);
};
export const read = (root: string, path: string): string => readFileSync(join(root, path), 'utf8');
/** Folders Timon works in, which must be gone once a gesture is over. */
export const undoFolders = (): string[] => {
  const root = join(TIMON_HOME, 'compare-undo');
  return existsSync(root) ? readdirSync(root) : [];
};

export type Bench = Awaited<ReturnType<typeof underWay>>;
/** The first model finished, after `work` in its copy. */
export async function worked(work: (copy: string, bench: Bench) => void): Promise<Bench> {
  const bench = await underWay();
  work(copyOf(bench.ids[0]), bench);
  answer(bench.ids[0], 'Done.');
  return bench;
}
/** A file changed, one deleted, one added in folders that did not exist. */
export const broad = (copy: string): void => {
  writeFileSync(join(copy, 'README.md'), 'one\nTWO\n');
  rmSync(join(copy, 'src', 'old.txt'));
  put(copy, 'deep/er/new.txt', 'new\n');
};

/** Keeping the first model is refused, and nothing moved: the project, the conversation, the copies. */
export async function keepRefused({ repo, origin, ids, group }: Bench, status: number, code: string) {
  const state = () => JSON.stringify([snapshot(repo), thread(origin), snapshotOfCopies(ids)]);
  const before = state();
  const r = await keep(origin, group, ids[0]);
  assert.deepEqual([r.status, r.json.code], [status, code], JSON.stringify(r.json));
  assert.equal(state(), before);
  assert.deepEqual(undoFolders(), []);
  const view = await detail(origin, group);
  assert.deepEqual([view.kept, view.applied, view.discarded], [null, null, false]);
  return r.json;
}
const snapshotOfCopies = (ids: readonly string[]) => ids.map((id) => (existsSync(copyOf(id)) ? git(copyOf(id), 'status', '--porcelain') : 'gone'));
