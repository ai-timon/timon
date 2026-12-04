/**
 * Who runs a step of a Kanban pipeline, told apart from what the step is.
 *
 * A step has a KIND (what Timon does with it: a code task, a review verdict,
 * a merge sha, a doc) and a RUNNER (which agent does it). The runner is the
 * project post the step declares (`role`, the agent of that post in the
 * task's project, as always) unless the step names an agent of its own
 * (`agent`, user pipelines only), which then wins.
 *
 * A named agent works in its own folder, so it only runs in a task of the
 * project its config names explicitly (`config.project`) and only when that folder is in the project's
 * own Git repository (`inProjectRepository`): a pipeline is AVAILABLE in a
 * project when every step an agent runs resolves to such an agent there. The
 * repository rule is what keeps a chain in ONE repository whoever runs its
 * steps, so the merge, the worktree GC and the pruning keep resolving it as
 * they always did, from the task's own agent and project. The planner, the task form
 * and the task routes offer or refuse a pipeline on this, and the dispatcher
 * blocks a step whose named agent was removed or moved since
 * (`stepAgentRefusal`), never falling back on the post in silence.
 */
import { existsSync } from 'node:fs';
import { loadConfig } from './agent-config.js';
import { repositoryOfSync } from './git.js';
import { previewRoleAgent, roleForTaskType } from './agent-seed.js';
import { agentNameKey } from './agent-name.js';
import { dbApi, isTaskType } from './db.js';
import { agentConfig } from './paths.js';
import { isChainStepKind, type PipelineDefinition, type PipelineStep } from './pipeline-definition.js';
import { partStepOf } from './pipeline-evaluator.js';
import { readRoles, type TaskRole } from './projects.js';
import { taskProjectSlug } from './task-project.js';

/**
 * The agent the `kind` step of `definition` names, or null: a built-in, a
 * kind the definition has no daemon part step for, or a step that runs on its
 * post. Read from the part step the daemon chains (`partStepOf`), the one the
 * task of that kind stands for.
 */
export function stepAgentOf(definition: PipelineDefinition, kind: string): string | null {
  if (definition.builtin) return null;
  return partStepOf(definition, kind)?.agent ?? null;
}

/** Does the agent exist? A name that is not one path segment does not. */
function agentExists(name: string): boolean {
  try {
    return existsSync(agentConfig(name));
  } catch {
    return false;
  }
}

/**
 * The project an agent explicitly belongs to (`config.project`); `undefined`
 * when the agent does not exist, null when its config names none. Never
 * guessed from its folder: a named agent runs a project's steps only when its
 * owner said it belongs there.
 */
export function agentProjectOf(name: string): string | null | undefined {
  if (!agentExists(name)) return undefined;
  try {
    return loadConfig(name).project?.trim() || null;
  } catch {
    return null;
  }
}

function sameProject(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && agentNameKey(a) === agentNameKey(b);
}

/** Why a pipeline cannot run in a project: the first step an agent runs that
 *  resolves to no agent there. `agent` is the step's own, never the caller's. */
export type PipelineUnavailable =
  | { step: string; kind: string; reason: 'no_agent' }
  | { step: string; kind: string; reason: 'agent_elsewhere'; agent: string }
  | { step: string; kind: string; reason: 'agent_other_repo'; agent: string };

/**
 * Does the agent `name` work in the Git repository of `project`'s folder
 * (`repositoryOfSync`: its checkout, a worktree or a subfolder of it)? An
 * agent outside Git, or in another repository, does not. Two identities that
 * do not resolve are never the same repository: a project with no repository
 * (no folder, or one outside Git) has none a named agent could share, so a
 * step that names its agent cannot run there.
 */
export function inProjectRepository(name: string, project: string): boolean {
  const own = agentRepositoryOf(name);
  return own !== null && own === projectRepositoryOf(project);
}

/** The Git repository an agent's folder is in (`repositoryOfSync`), or null. */
export function agentRepositoryOf(name: string): string | null {
  let cwd: string | null = null;
  try { cwd = loadConfig(name).cwd ?? null; } catch { cwd = null; }
  return repositoryOfSync(cwd);
}

/** The Git repository of a project's folder, or null: none registered, or outside Git. */
export function projectRepositoryOf(project: string): string | null {
  return repositoryOfSync(dbApi.getProjectRow(project.toLowerCase())?.cwd ?? null);
}

/** The steps an agent runs: the part steps the daemon chains, and a job step
 *  a project post runs (the pull request task, on the merge post). */
function agentRunSteps(definition: PipelineDefinition): PipelineStep[] {
  return definition.steps.filter((s) => (isChainStepKind(s.kind) && s.scope === 'part' && s.createdBy === 'daemon')
    || (s.scope === 'job' && s.role !== undefined));
}

/**
 * Does the project's post have an agent the dispatcher would run? The doc
 * post runs on the librarian, whose absence only skips the doc (the kind's
 * own behaviour): never a reason to refuse. Any other post resolves as the
 * dispatcher resolves it (pin, holder, naming default): an agent that does not
 * exist yet is seeded when the project has a folder, so only a project with
 * neither has no agent for it.
 */
function postHasAgent(project: string, role: string): boolean {
  if (role === 'doc' || !isTaskType(role)) return true;
  let spec;
  try { spec = readRoles(project.toLowerCase())[role as TaskRole]; } catch { spec = undefined; }
  const preview = previewRoleAgent(project, roleForTaskType(role), spec);
  if (!preview) return true;
  if (preview.exists) return true;
  return !!dbApi.getProjectRow(project.toLowerCase())?.cwd;
}

/**
 * Why `definition` cannot run in `project`, or null when it can. Built-ins are
 * never refused: they name no agent, and their posts resolve exactly as they
 * always did. A named agent runs only in its own project; with no project in
 * context, a named agent has no project to run in, while a post keeps today's
 * resolution (the task's own agent).
 */
export function pipelineUnavailable(definition: PipelineDefinition, project: string | null): PipelineUnavailable | null {
  if (definition.builtin) return null;
  for (const step of agentRunSteps(definition)) {
    if (step.agent !== undefined) {
      if (!project || !sameProject(agentProjectOf(step.agent), project)) {
        return { step: step.id, kind: step.kind, reason: 'agent_elsewhere', agent: step.agent };
      }
      if (!inProjectRepository(step.agent, project)) {
        return { step: step.id, kind: step.kind, reason: 'agent_other_repo', agent: step.agent };
      }
      continue;
    }
    if (project && !postHasAgent(project, step.role ?? step.kind)) return { step: step.id, kind: step.kind, reason: 'no_agent' };
  }
  return null;
}

/**
 * The project a pipeline is judged against when the caller names none: the
 * project of the code step's named agent, since the root runs there. Null
 * when neither says.
 */
export function pipelineProjectFor(definition: PipelineDefinition, project: string | null): string | null {
  if (project) return project;
  const code = stepAgentOf(definition, 'code');
  return code ? agentProjectOf(code) ?? null : null;
}

/**
 * Whether a task created on `agentName`, in `project` when the request names
 * one, can run `definition`, and the project it runs it in: the rule
 * POST /api/tasks applies, and the one the task form's list asks for
 * (`GET /api/kanban/pipelines?agent=`), so what the form offers is what the
 * creation accepts. With no project named, the agent's own project counts;
 * with none either, a named code agent's project (`pipelineProjectFor`); with
 * none at all, a pipeline whose step names an agent has no project to run in.
 */
export function taskPipelineAvailability(
  definition: PipelineDefinition,
  project: string | null,
  agentName: string | null,
): { project: string | null; unavailable: PipelineUnavailable | null } {
  let own = project || null;
  if (!own && agentName) { try { own = taskProjectSlug({}, loadConfig(agentName)); } catch { own = null; } }
  const judged = pipelineProjectFor(definition, own);
  return { project: judged, unavailable: pipelineUnavailable(definition, judged) };
}

/** The reason in one English sentence, for an error or a log. */
export function describePipelineUnavailable(u: PipelineUnavailable): string {
  if (u.reason === 'no_agent') return `not available in this project: no agent for the ${u.kind} step`;
  if (u.reason === 'agent_other_repo') return `not available in this project: ${u.agent}, who runs the ${u.kind} step, works in another repository`;
  return `not available in this project: ${u.agent}, who runs the ${u.kind} step, is not in this project`;
}

/**
 * Why the step `step` cannot run its task in a chain of `project`, or null:
 * the agent it names no longer exists, belongs to another project now, or
 * no longer works in the project's repository.
 * The dispatcher blocks the task with it before the spawn.
 */
export function stepAgentRefusal(step: Pick<PipelineStep, 'agent' | 'kind'>, project: string | null): string | null {
  if (step.agent === undefined) return null;
  const home = agentProjectOf(step.agent);
  if (home === undefined) return `the agent ${step.agent} that runs the ${step.kind} step no longer exists`;
  if (!project || !sameProject(home, project)) return `the agent ${step.agent} that runs the ${step.kind} step is no longer in this task's project`;
  if (!inProjectRepository(step.agent, project)) return `the agent ${step.agent} that runs the ${step.kind} step works in another repository than this task's project`;
  return null;
}
