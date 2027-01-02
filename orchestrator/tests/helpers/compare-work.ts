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

const { AGENT, PAIRS, call, conversation } = await import('./compare-models.js');
const agent = await import('../../src/agent.js');
const { dbApi } = await import('../../src/db.js');
const { compareCopyName } = await import('../../src/compare-missions.js');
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

/** Makes `cwd` the folder of the agent the conversations belong to. */
export function workIn(cwd: string): void {
  agent.upsertAgent({
    name: AGENT,
    system_prompt: 'Test agent.',
    config: {
      backend: 'claude', cwd, skills: [], mcp_servers: ['timon'], memory_scope: 'NONE',
      permission_mode: 'bypassPermissions', allowed_tools: ['Bash', 'Write', 'Edit'],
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
