/**
 * System area `git`: the repository of a project, as the daemon reads and moves
 * it. Tasks, missions and the release of worktrees use the same functions.
 */
import type { z } from 'zod';
import type { CwdReport } from './shared.js';

/** Git did not answer in time: nothing is known of the repository, which is not the same as git saying there is none. */
export declare class GitNoAnswerError extends Error {
  constructor(cwd: string);
}

export type GitDashboard = {
  ok: boolean;
  /** Inspected working dir (project cwd). */
  repo: string | null;
  /** Detected base branch (main, otherwise master, otherwise current). */
  base: string | null;
  currentBranch: string | null;
  branches: GitBranch[];
  /** Files with indexed (staged) changes. */
  staged: string[];
  /** Modified files not indexed (unstaged, tracked). */
  unstaged: string[];
  /** Untracked files. */
  untracked: string[];
  error?: string;
  /**
   * Stable name of `error` the client translates: `not_a_repository` for a folder git does not manage, which the
   * widget shows as a state, not a failure.
   */
  code?: string;
};

export type GitBranch = {
  name: string;
  /** Branch currently checked out in the main worktree. */
  current: boolean;
  /** Already merged into the base (main/master). */
  merged: boolean;
  /** Commits ahead of the base. */
  ahead: number;
  /** Commits behind the base. */
  behind: number;
  /** Timestamp (ms epoch) of the branch's last commit. */
  lastCommitTs: number;
  /** Subject (1st line) of the last commit. */
  lastCommitSubject: string;
  /** Branch occupied by a linked worktree → neither switch nor delete possible. */
  worktree: boolean;
};

/** Lightweight git introspection scoped to an agent's working dir. */
export type GitInfo = {
  /** False when the agent has no folder or its folder is no repository: a null branch then means "nothing to show", not a detached HEAD. */
  repo: boolean;
  /** Current branch name, or null when detached / unavailable. */
  branch: string | null;
  /** True when working tree has any modifications. */
  dirty: boolean;
  /** When inside a git worktree, the worktree name (last path segment of the worktree directory); null for the main checkout. */
  worktree: string | null;
  /** Lines added / removed in tracked files against HEAD, staged or not. */
  added: number;
  removed: number;
  /**
   * Only when asked for a project: the cwd is a repository other than the project's (neither its checkout nor one
   * of its worktrees), so the project's branches are not the ones the agent works on.
   */
  foreignRepo?: boolean;
};

export type GitLog = {
  ok: boolean;
  repo: string | null;
  /** Full sha of HEAD; null in a repository without commits. */
  head: string | null;
  currentBranch: string | null;
  /** More commits exist past this page (ask again with `skip`). */
  truncated: boolean;
  commits: GitCommit[];
  error?: string;
};

export type GitCommit = {
  hash: string;
  short: string;
  /** Full shas, first parent first. */
  parents: string[];
  author: string;
  /** Author date, ms epoch (same unit as `GitBranch.lastCommitTs`). */
  ts: number;
  subject: string;
  refs: GitRef[];
};

/** A ref decorating a commit. */
export type GitRef = {
  kind: 'head' | 'branch' | 'remote' | 'tag';
  name: string;
};

export type GitWorktreeList = {
  ok: boolean;
  repo: string | null;
  worktrees: GitWorktree[];
  error?: string;
};

/** One entry of `git worktree list`. */
export type GitWorktree = {
  /** Absolute path, normalised for the host OS (git prints `C:/…` on Windows). */
  path: string;
  /** Full sha of the checked-out commit; null for a bare repository. */
  head: string | null;
  /** Short branch name (`refs/heads/` stripped); null when detached or bare. */
  branch: string | null;
  /** The first entry: the repository's own checkout, not a linked worktree. */
  main: boolean;
  /** The worktree the project's cwd sits in. */
  current: boolean;
  bare: boolean;
  detached: boolean;
  /** `locked` given, with its reason when there is one (empty string otherwise). */
  locked: string | null;
  /** The directory is gone: `git worktree prune` would drop the entry. */
  prunable: string | null;
};

export type RemoteChange = {
  git: GitRemoteStatus;
  remotes: GitRemoteEntry[];
  check: RemoteCheck | null;
};

export type GitRemoteStatus = CwdReport & {
  slug: string;
  state: GitRemoteState;
  cwd: string | null;
  /** current branch; null on a detached HEAD or a repository with no commit */
  branch: string | null;
  /** name of the publication remote: the one the current branch tracks, otherwise `origin`, otherwise the single declared remote. */
  remote_name: string | null;
  /**
   * number of declared remotes — beyond 1, the UI names the one it shows, otherwise the line is ambiguous on a
   * repository with two remotes
   */
  remote_count: number;
  /** url of the publication remote, as git stores it (ssh or https), its credentials masked if it was configured with some outside Timon */
  remote: string | null;
  /** the same remote as a clickable https url, null if it cannot be derived */
  remote_web: string | null;
  /** upstream ref of the current branch, e.g. */
  upstream: string | null;
  /** remote ref that ahead/behind are counted against — the upstream if there is one, otherwise a fallback; null = nothing published */
  compare_ref: string | null;
  /**
   * does the current branch exist on the remote? false = `ahead` is a gap against the default branch, NOT a "left
   * to push": none of its commits are published.
   */
  branch_published: boolean;
  /** unpushed local commits (exact) */
  ahead: number | null;
  /** remote commits not integrated — computed on local refs, hence stale as long as no `fetch` has run */
  behind: number | null;
  /** uncommitted entries (`git status --porcelain`) */
  dirty: number | null;
  /** false = repository without a single commit: nothing to push, and `gh repo create --push` would fail */
  has_commits: boolean;
  /** date of the last local commit, epoch ms */
  last_commit_at: number | null;
  /** date of the last `git fetch` (mtime of FETCH_HEAD), epoch ms */
  fetched_at: number | null;
  /** `gh` CLI available → the create button has a chance of succeeding */
  gh_available: boolean;
  /** GitHub account the repository would be created under, null if not authenticated */
  gh_account: string | null;
  /**
   * name that would be proposed for the repository — derived from the folder, NOT from the TIMON slug: this is
   * what GitHub will show, it must be visible before the click
   */
  default_repo_name: string | null;
  /**
   * local branches selectable for the push — the current one is always included even outside the ten most recent,
   * so it stays selectable after a `git branch -m` or in a repository with old branches.
   */
  branches: GitBranchInfo[];
  /**
   * every declared remote, the publication one included, with what each listed branch has left to push THERE: the
   * Publish tab can push to a remote other than the upstream, and must say how much would go out.
   */
  remotes: GitRemoteTarget[];
};

export type GitRemoteState = 'no-cwd'
/** the cwd is not a git repository */
| 'not-a-repo'
/** repository without a single remote → the code only lives on this disk */
| 'no-remote'
/** remote present, but the current branch has no upstream */
| 'no-upstream'
/** unpushed local commits */
| 'ahead'
/** branch aligned with its upstream */
| 'synced';

export type GitBranchInfo = {
  name: string;
  /** upstream ref, e.g. `origin/main`; null = tracking never configured */
  upstream: string | null;
  /**
   * remote ref that ahead/behind are counted against: the upstream, otherwise the remote branch of the same name,
   * otherwise the remote's default branch; null = nothing comparable (no remote, empty remote)
   */
  compare_ref: string | null;
  /** local commits pending on THIS branch, counted against `compare_ref`; null if there is nothing to compare against */
  ahead: number | null;
  /** remote commits not integrated on THIS branch; null if there is nothing to compare against */
  behind: number | null;
  /**
   * false = branch never published: ALL of its commits exist only on this disk, whatever `ahead` says (which is
   * then a gap against the default branch, not a "left to push").
   */
  published: boolean;
};

export type GitRemoteTarget = {
  name: string;
  /** where a push goes: the push url when one is set apart, otherwise the fetch url; credentials masked */
  url: string | null;
  /** the same remote as a clickable https url, null if it cannot be derived */
  web: string | null;
  /** one entry per branch of `branches`, same order */
  branches: GitRemoteTargetBranch[];
};

export type GitRemoteTargetBranch = {
  name: string;
  /**
   * `<remote>/<branch>` exists locally; false = the branch is absent from that remote (as of the last fetch or
   * push), so all of it would go out
   */
  published: boolean;
  /** local commits missing from `<remote>/<branch>`; null when the branch is absent from the remote or the count did not resolve */
  ahead: number | null;
};

export type GitRemoteEntry = {
  name: string;
  /** fetch url as configured, credentials masked */
  url: string | null;
  /** push url when one is set apart from the fetch url, credentials masked */
  push_url: string | null;
};

/** Outcome of reaching a remote right after saving it. */
export type RemoteCheck = {
  ok: true;
} | {
  ok: false;
  error: string;
};

export type RemoteUrlCheck = {
  ok: true;
  url: string;
  kind: RemoteUrlKind;
} | {
  ok: false;
  reason: RemoteUrlRefusal;
};

export type RemoteUrlKind = 'ssh' | 'https' | 'http' | 'git' | 'file' | 'path';

export type RemoteUrlRefusal = 'empty' | 'too-long' | 'control-chars' | 'option' | 'credentials' | 'scheme' | 'host' | 'ambiguous' | 'user'
  | 'malformed';

export type ProjectRepo = {
  /** Path relative to the project folder, `/`-separated; `''` is the root. */
  path: string;
  /** What the picker shows: the folder's name, the project's for the root. */
  name: string;
};

/** What `timon.git` holds. */
export interface SystemGit {
  GIT_LOG_MAX: number;
  /** Git did not answer in time: nothing is known of the repository, which is not the same as git saying there is none. */
  GitNoAnswerError: typeof GitNoAnswerError;
  /** Branch switch in the repo's main worktree. */
  gitCheckout: (cwd: string, branch: string) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  gitDashboard: (cwd: string, cached?: boolean) => Promise<GitDashboard>;
  /** Deletes a local branch. */
  gitDeleteBranch: (cwd: string, branch: string, force?: boolean) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  /**
   * `projectCwd` (the project's folder, null when it has none) asks whether the agent's repository is the
   * project's: both `--git-common-dir` resolve to the same directory for the main checkout, a linked worktree or a
   * subfolder of either.
   */
  gitInfo: (agentName: string, projectCwd?: string | null, cached?: boolean) => Promise<GitInfo>;
  gitLog: (cwd: string, opts: {
    limit: number;
    skip: number;
  }, cached?: boolean) => Promise<GitLog>;
  /**
   * One value for what the folder holds, commits and uncommitted changes together: equal values mean that nothing
   * moved. `null` outside a repository, or when git does not answer.
   */
  gitWorkState: (cwd: string | null | undefined) => Promise<string | null>;
  gitWorktrees: (cwd: string, cached?: boolean) => Promise<GitWorktreeList>;
  validBranchName: (name: string) => boolean;
  /**
   * `git remote add`. The remote is kept even when it cannot be reached: `check` says why, in git's words, and the
   * url can then be corrected.
   */
  addRemote: (slug: string, opts: {
    name: string;
    url: string;
    check?: boolean;
  }, repo?: string) => Promise<RemoteChange>;
  /** Creates the remote repository on GitHub and pushes the current branch. */
  createRemote: (slug: string, opts?: {
    private?: boolean;
    name?: string;
    description?: string;
  }, repo?: string) => Promise<GitRemoteStatus>;
  /** Explicit `git fetch`: the only way to refresh `behind`, which the status never recomputes on its own. */
  fetchRemote: (slug: string, repo?: string) => Promise<GitRemoteStatus>;
  remoteStatus: (slug: string, repo?: string, cached?: boolean) => Promise<GitRemoteStatus>;
  /** Every remote of the project's repository, not only the publication one. */
  listRemotes: (slug: string, repo?: string) => Promise<GitRemoteEntry[]>;
  /** Pushes a local branch to ITS tracking remote, or to `remote` when one is named. */
  pushRemote: (slug: string, branch?: string, repo?: string, remote?: string) => Promise<GitRemoteStatus>;
  /** `git remote remove`: git also drops the remote-tracking branches and the tracking configuration of the branches that followed it. */
  removeRemote: (slug: string, name: string, repo?: string) => Promise<RemoteChange>;
  /** `git remote set-url` on the fetch url; a separate push url is left alone. */
  setRemoteUrl: (slug: string, opts: {
    name: string;
    url: string;
    check?: boolean;
  }, repo?: string) => Promise<RemoteChange>;
  checkRemoteUrl: (raw: string) => RemoteUrlCheck;
  REMOTE_URL_MAX: number;
  REMOTE_URL_MESSAGES: Record<RemoteUrlRefusal, string>;
  /** The repositories a project folder holds, and the folder of one of them. */
  discoverRepos: (projectCwd: string) => Promise<ProjectRepo[]>;
  REPO_PATH: z.ZodType<string>;
  /** The folder of `repo` inside the project folder `projectCwd`; the project folder itself when `repo` is absent. */
  resolveRepoCwd: (projectCwd: string, repo?: string) => string;
  /** The next read asks git again. */
  invalidateGitReads: () => void;
  /** The folder a project is registered with; `null` without one. */
  projectCwd: (slug: string) => string | null;
}
