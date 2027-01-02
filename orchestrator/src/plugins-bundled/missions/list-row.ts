/**
 * One mission as the lists send it: `GET /api/missions` and the conversations
 * (`conversation-routes.ts`) show the same row, so they build it here.
 */
import { clientTurnState, isRunning, loadConfig } from '../../agent.js';
import { missionModel } from '../../agent-config.js';
import { readAgentDisplayName } from '../../agent-display-name.js';
import { projectWritesOf } from '../../cross-project-writes.js';
import { dbApi, type MissionListRow } from '../../db.js';
import { missionLiveness } from '../../mission-liveness.js';
import { missionNameOf } from '../../mission-title-fork.js';
import { listPending as listPendingPermissions } from '../../permissions.js';
import { servedIconUrl } from '../../uploads.js';
import type { ScopedDb } from '../../users/scoped-db.js';

/** Characters of the brief the LIST carries. The chat rail refetches the list
 *  every 10 s and only paints a title, yet full briefs made up 1.25 MB of a
 *  1.4 MB response (2026-09-26). Every list consumer shows at most 200
 *  characters, after a `TASK_ID: <uuid>` line; the full text stays on
 *  `GET /api/missions/:id`. Newlines are kept: clients pick the first line. */
export const MISSION_LIST_PREVIEW_CHARS = 300;

export function missionPreview(mission: string | null): string {
  const text = mission ?? '';
  if (text.length <= MISSION_LIST_PREVIEW_CHARS) return text;
  let end = MISSION_LIST_PREVIEW_CHARS - 1;
  // Never split a surrogate pair: half an emoji serialises as U+FFFD.
  const code = text.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  return `${text.slice(0, end)}\u2026`;
}

/**
 * What turns the rows of one response into what the client reads. `missionIds`
 * are all the rows it will be given; `archivedFor` is the person whose archive
 * and pins each row tells, if there is one.
 */
export function missionRowShaper(scope: ScopedDb, archivedFor: string | undefined, missionIds: readonly string[]) {
  const projectWrites = projectWritesOf(missionIds);
  // Group pending permission requests by mission so each card can flag
  // "action required" and deep-link to the earliest unresolved request.
  const pendingByMission = new Map<string, { id: string; created_at: number }>();
  for (const p of listPendingPermissions()) {
    const cur = pendingByMission.get(p.mission_id);
    if (!cur || p.created_at < cur.created_at) {
      pendingByMission.set(p.mission_id, { id: p.id, created_at: p.created_at });
    }
  }
  // Cache loadConfig per request: several missions often share the same
  // agent, avoiding N reads of the same config.json from disk.
  const cfgCache = new Map<string, ReturnType<typeof loadConfig>>();
  const cfgFor = (name: string) => {
    let c = cfgCache.get(name);
    if (!c) { try { c = loadConfig(name); } catch { c = {}; } cfgCache.set(name, c); }
    return c;
  };
  // The name of a fork's source, read within the viewer's scope: a viewer
  // only learns the name of a mission it may see. Forks are few: per source, once.
  const forkSourceNames = new Map<string, string | null>();
  const forkSourceName = (id: string): string | null => {
    if (!forkSourceNames.has(id)) {
      const src = scope.getMission(id);
      forkSourceNames.set(id, src ? missionNameOf(src) || null : null);
    }
    return forkSourceNames.get(id) ?? null;
  };
  return (m: MissionListRow) => {
    const pa = pendingByMission.get(m.id) ?? null;
    const cfg = cfgFor(m.agent_name);
    // Whether the caller archived or pinned it. Read per row: an ancestor
    // (`?ancestors=1`) is read past the archive filter, so the filter alone
    // does not say it.
    const own = dbApi.missionUserState(archivedFor, m.id);
    // Read off the row (mission_stats): per-row lookups here were most of
    // the cost of a 300-row page. Same predicate as `missionTurnEnded`.
    const resultModel = m.stats_ready === 1 ? m.last_result_model : dbApi.getLastResultModel(m.id);
    const alive = isRunning(m.id);
    // A replay Timon still owes keeps the turn open (TODO #666).
    const { turnActive, turnComplete } = clientTurnState(
      m.id, m.last_result_id !== null && m.last_result_id > (m.last_user_id ?? -1),
    );
    const fine = missionLiveness({
      status: m.status, process_alive: alive, turn_active: turnActive,
      turn_complete: turnComplete, interrupted_reason: m.interrupted_reason,
    });
    return {
      id: m.id,
      agent_name: m.agent_name,
      mission: missionPreview(m.mission),
      status: m.status,
      started_at: m.started_at,
      ended_at: m.ended_at,
      exit_code: m.exit_code,
      source_channel: m.source_channel,
      origin: m.origin,
      // TIM-0118: who the mission belongs to, joined on the already scoped
      // rows — a viewer only learns the owner of a mission it already sees.
      owner: m.owner_user_id && m.owner_name !== null
        ? { id: m.owner_user_id, name: m.owner_name, avatar_url: m.owner_avatar_url }
        : null,
      total_cost_usd: m.total_cost_usd,
      tokens_in: m.tokens_in,
      tokens_out: m.tokens_out,
      span_tools: m.span_tools,
      span_errors: m.span_errors,
      duration_ms: m.duration_ms,
      running: alive,
      // `running` = process alive; on a persistent backend it remains so
      // between turns. "Is it thinking NOW?" lives in memory, in the turn
      // state — without this field, the chat rail could animate only the open
      // mission (its own SSE stream), showing just one of two active missions.
      turn_active: turnActive,
      turn_complete: turnComplete,
      // The four facts above, folded into one label (mission-liveness.ts).
      liveness: fine.liveness,
      interrupted_reason: fine.interrupted_reason,
      ...dbApi.missionPendingWork(m.id, m.agent_name, m.status),
      event_count: m.event_count,
      // The other projects this mission wrote into: a badge in either list (TODO #1239).
      project_writes: projectWrites.get(m.id) ?? [],
      pending_action_at: pa?.created_at ?? null,
      pending_action_id: pa?.id ?? null,
      task_id: m.task_id,
      task_title: m.task_title,
      title: m.title ?? null,
      title_source: m.title_source ?? null,
      // The backend CLI's own session (claude session, codex thread…), for
      // diagnosis. Same scoped rows as the rest of the list: a viewer only
      // ever reads the session of a mission it already sees.
      session_id: m.session_id ?? null,
      // The mission that launched this one (mission_spawn, or the series
      // orchestrator for a Kanban task): the chat rail groups by it.
      parent_mission_id: m.parent_mission_id ?? null,
      // The agent that launched it: the Agents canvas draws the delegation
      // between the two while it runs. The launcher's mission may be off
      // the page, its agent's name is what the canvas needs.
      parent_agent: m.parent_agent ?? null,
      // The conversation this one was forked from, and its name when the
      // viewer sees it: the row shows the link.
      forked_from: m.forked_from ?? null,
      forked_from_title: m.forked_from ? forkSourceName(m.forked_from) : null,
      archived: own.archived_at !== null,
      pinned: own.pinned_at !== null,
      pinned_at: own.pinned_at,
      task_type: m.task_type,
      last_event_at: m.last_event_at,
      agent_display_name: readAgentDisplayName(cfg.display_name),
      agent_emoji: cfg.emoji ?? null,
      agent_color: cfg.color ?? null,
      agent_icon_url: servedIconUrl(cfg.icon_url),
      agent_role: cfg.role ?? null,
      agent_role_emoji: null,
      model: resultModel ?? missionModel(cfg, m),
    };
  };
}

export type ShapedMissionRow = ReturnType<ReturnType<typeof missionRowShaper>>;
