/**
 * When a work return no longer resumes the mission that started the work.
 *
 * A return is delivered into its owner mission, whatever its age (`wake.ts`).
 * An orchestrator that launches work all day therefore never ends its
 * conversation, and every model call reads the whole of it again (issue #445).
 * Above `TIMON_RETURN_RESUME_MAX_CONTEXT` tokens the return opens a fresh
 * mission of the same agent instead: its CONTINUATION. The link is written on
 * the new mission (`continues_mission` in its source, and its parent), so the
 * later returns of the old one go to it, across restarts too.
 *
 * Off by default (0): nothing here then changes where a return goes.
 */
import { existsSync } from 'node:fs';
import { dbApi, type MissionRow } from './db.js';
import { lastContextSnapshot } from './mission-context-usage.js';
import { isReadOnlySource } from './read-only-mark.js';
import { settingNum } from './settings.js';
import { isPluginOwner } from './users/api-tokens.js';
import { isConversionSource } from './users/conversion-mission.js';
import { truncateFinalReport } from './wake-digest.js';

const LIMIT_KEY = 'TIMON_RETURN_RESUME_MAX_CONTEXT';

/** What a handover quotes of the first request and of a stored summary: enough
 *  to know the goal, since the new mission pays for it at every call. */
const QUOTE_MAX = 2_000;

function contextTokens(missionId: string): number {
  return lastContextSnapshot(missionId, Number.MAX_SAFE_INTEGER)?.tokens ?? 0;
}

/**
 * Whether another mission can carry on this one's work. Not when something
 * outside knows the mission by its id and waits for it: a Kanban task or a
 * workflow it runs, the agent that delegated it and is owed its return, a
 * plugin (a bot's conversation) or another machine.
 *
 * Nor when its source confines it (a read-only mission, the conversion of a
 * browser recording): the new mission would not carry that mark, and would read
 * text nobody vouches for with every tool of the agent.
 */
function canBeContinued(m: MissionRow): boolean {
  if (isReadOnlySource(m.source_meta) || isConversionSource(m.source_meta)) return false;
  if (m.task_id || m.workflow_run_id || m.workflow_node_id) return false;
  if (m.parent_agent && m.parent_agent !== m.agent_name) return false;
  if (isPluginOwner(m.owner_user_id) || m.source_channel?.startsWith('plugin:')) return false;
  // Its folder is gone: a new mission could not start there either.
  if (m.cwd_override && !existsSync(m.cwd_override)) return false;
  return dbApi.missionRemoteOrigin(m.id) === null;
}

/** The mission's context is above the limit set for returns. An unknown size is
 *  not: the mission is then resumed, as without a limit. */
export function aboveReturnLimit(missionId: string): boolean {
  const limit = settingNum(LIMIT_KEY);
  return limit > 0 && contextTokens(missionId) > limit;
}

/** A return must not resume this mission: another one is to continue it. */
export function outgrewReturns(missionId: string): boolean {
  if (!aboveReturnLimit(missionId)) return false;
  const mission = dbApi.getMission(missionId);
  return !!mission && canBeContinued(mission);
}

/** The mission `m` was opened to continue, or null. */
function continuedMissionOf(m: MissionRow): string | null {
  if (m.source_channel !== 'wake' || !m.source_meta) return null;
  try {
    const meta: unknown = JSON.parse(m.source_meta);
    const id = meta && typeof meta === 'object' && 'continues_mission' in meta ? meta.continues_mission : null;
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

/**
 * Where the returns of `missionId` go: the mission itself while it is under the
 * limit (compacting it brings them back), else the latest mission that
 * continues it. One that ended without a session cannot take them: it is
 * skipped, and the return opens another.
 */
export function continuationOf(missionId: string): string {
  let current = missionId;
  const seen = new Set<string>();
  while (!seen.has(current) && outgrewReturns(current)) {
    seen.add(current);
    const next = dbApi.listChildMissions(current)
      .filter((child) => continuedMissionOf(child) === current && (child.session_id || child.status === 'running'))
      .at(-1);
    if (!next) break;
    current = next.id;
  }
  return current;
}

function quote(text: string): string {
  const trimmed = text.trim();
  return trimmed.length <= QUOTE_MAX ? trimmed : `${trimmed.slice(0, QUOTE_MAX).trimEnd()}\n… (truncated)`;
}

/** The mission a chain of continuations started from: it holds the request. */
function firstMissionOf(from: MissionRow): MissionRow {
  let first = from;
  const seen = new Set([first.id]);
  for (let id = continuedMissionOf(first); id && !seen.has(id); id = continuedMissionOf(first)) {
    const previous = dbApi.getMission(id);
    if (!previous) break;
    seen.add(id);
    first = previous;
  }
  return first;
}

/** What the new mission reads before the returns. Built from what is stored:
 *  asking the old mission for it would read its whole context once more. */
export function handoverNote(from: MissionRow): string {
  const lastAnswer = dbApi.getMissionFinalText(from.id);
  return [
    `You continue mission \`${from.id}\`${from.title ? ` ("${from.title}")` : ''}, which started the work returned below.`,
    `Its context reached ${contextTokens(from.id)} tokens, above the limit for returns (${LIMIT_KEY}), so you`,
    `start with an empty one and its work is now yours. Before you relaunch or redo anything, check the`,
    `Kanban (\`kanban_list\`) and, when a detail is missing, the old mission (\`mission_status\`, \`timon status ${from.id}\`).`,
    ``,
    `## What was asked first`,
    ``,
    quote(firstMissionOf(from).mission),
    ``,
    ...(from.summary ? [`## Summary of the old mission`, ``, quote(from.summary), ``] : []),
    ...(lastAnswer ? [`## Its last answer`, ``, truncateFinalReport(lastAnswer, from.id), ``] : []),
    `## Returns to process`,
    ``,
  ].join('\n') + '\n';
}
