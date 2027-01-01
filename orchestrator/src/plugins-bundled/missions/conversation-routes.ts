/**
 * The missions list by conversation (`mission-conversations.ts`).
 *
 *   GET /api/missions/conversations   one row per conversation, paged on the conversations
 *   GET /api/missions/:id/works       what one conversation started, one row per work
 *   GET /api/missions/groups/works    what one group of missions holds, in the same two shapes
 *
 * Authentication: all need an identity (401 without), and read only the
 * missions the caller may see; a mission they may not see answers the 404 of a
 * missing one. An agent or the CLI reads them too: it has no archive and no pin.
 *
 * Registered before `/api/missions/:id`, which would otherwise take
 * `conversations` for an id.
 */
import type { IRouter, Request } from 'express';
import { z } from 'zod';
import { listAgents, missionTurnActive } from '../../agent.js';
import { apiError } from '../../api-error.js';
import { MISSION_ARCHIVED_FILTERS } from '../../db.js';
import { readConversations, WORK_STATES, type ConversationFilter, type ConversationWork, type LiveMissions } from '../../mission-conversations.js';
import { MISSION_ORIGIN_FILTERS } from '../../mission-origin.js';
import { listPending, pendingPermissionSummaries } from '../../permissions.js';
import { isPersonAuth, requireAuth, viewerFromRequest } from '../../users/identity.js';
import { scopedDb, type ScopedDb } from '../../users/scoped-db.js';
import { MISSION_GROUP_ID } from '../../mission-groups/registry.js';
import { missionsOfGroup } from '../../mission-groups/view.js';
import { missionNameOf } from '../../mission-title-fork.js';
import { missionRowShaper, type ShapedMissionRow } from './list-row.js';

export const CONVERSATIONS_MAX = 100;
const WORKS_MAX = 200;
/** What the first page adds past itself: a handful each, never a second list. */
const WAITING_MAX = 100;
const PINNED_MAX = 100;

const PLACE = /^(\d{1,15}),([A-Za-z0-9._:-]{1,128})$/;
const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(CONVERSATIONS_MAX).default(40),
  /** The `next_cursor` of the previous page. */
  before: z.string().regex(PLACE, 'expected <last activity>,<mission id>').transform((cursor) => {
    const [, at, id] = PLACE.exec(cursor)!;
    return { at: Number(at), id: id! };
  }).optional(),
  agent: z.string().min(1).max(200).optional(),
  project: z.string().min(1).max(200).optional(),
  origin: z.enum(MISSION_ORIGIN_FILTERS).optional(),
  archived: z.enum(MISSION_ARCHIVED_FILTERS).default('hide'),
});

const WORK_PLACE = /^([a-z]{1,10}),(\d{1,15}),([A-Za-z0-9._:-]{1,128})$/;
const WorksQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(WORKS_MAX).default(50),
  before: z.string().regex(WORK_PLACE, 'expected <state>,<last activity>,<work id>').transform((cursor, ctx) => {
    const [, state, at, id] = WORK_PLACE.exec(cursor)!;
    const rank = (WORK_STATES as readonly string[]).indexOf(state!);
    if (rank < 0) { ctx.addIssue({ code: 'custom', message: `unknown state: ${state}` }); return z.NEVER; }
    return { rank, at: Number(at), id: id! };
  }).optional(),
});

/** What a screen unfolds at once; past it, the search by group pages through everything. */
const GROUP_MAX = 200;
const GroupWorksQuerySchema = z.object({ group: z.string().regex(MISSION_GROUP_ID, 'expected <plugin>:<group id>') }).strict();

const issuesOf = (error: z.ZodError) => error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);

/** The person whose archive and pins apply, as in `GET /api/missions`. */
function personOf(req: Request): string | undefined {
  return isPersonAuth(req.auth) && req.auth.user ? req.auth.user.id : undefined;
}

function liveMissions(): LiveMissions {
  const actions = new Map<string, { id: string; at: number }>();
  for (const card of listPending()) {
    const first = actions.get(card.mission_id);
    if (!first || card.created_at < first.at) actions.set(card.mission_id, { id: card.id, at: card.created_at });
  }
  return {
    turnActive: missionTurnActive,
    cards: new Map([...pendingPermissionSummaries()].map(([mission, { kind, since }]) => {
      // The summary counts MCP elicitations, which `listPending` leaves out: an
      // older one is what `kind` and `since` describe, not this card.
      const action = actions.get(mission);
      return [mission, { kind, since, action_id: action?.at === since ? action.id : null }];
    })),
  };
}

/** Whether a work stands after the cursor, in the order `works` gives them. */
function isAfter(work: ConversationWork, cursor: { rank: number; at: number; id: string }): boolean {
  const rank = WORK_STATES.indexOf(work.state);
  if (rank !== cursor.rank) return rank > cursor.rank;
  return work.last_activity_at < cursor.at || (work.last_activity_at === cursor.at && work.id < cursor.id);
}

/** The rows of `ids`, all read at once, for any of them in the order asked. */
function conversationRows(scope: ScopedDb, person: string | undefined, reader: ReturnType<typeof readConversations>, ids: readonly string[]) {
  const shape = missionRowShaper(scope, person, ids);
  const rows = new Map(scope.listMissionRowsByIds(ids).map((row) => [row.id, row]));
  const summaries = reader.summaries(ids);
  return (roots: readonly string[]) => roots.flatMap((root) => {
    const row = rows.get(root);
    const summary = summaries.get(root);
    if (!row || !summary) return [];
    const { project, ...conversation } = summary;
    return [{ ...shape(row), project, conversation }];
  });
}

export function registerConversationRoutes(app: IRouter): void {
  app.get('/api/missions/conversations', (req, res) => {
    if (!requireAuth(req, res)) return;
    const query = ListQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ ...apiError('invalid_query', 'invalid query'), issues: issuesOf(query.error) });
      return;
    }
    const { limit, before, agent, project, origin, archived } = query.data;
    const person = personOf(req);
    const filter: ConversationFilter = {
      ...(agent ? { agents: [agent] } : project
        ? { agents: listAgents().filter((a) => a.project === project).map((a) => a.name), wroteInto: project }
        : {}),
      origin, archived, archivedFor: person,
    };
    const viewer = viewerFromRequest(req);
    const reader = readConversations(viewer, liveMissions());
    const page = reader.page(filter, limit, before);

    // What must head the list wherever it stands: what waits for the person, and
    // their pins. The first page alone brings them, each conversation once.
    const shown = new Set(page.roots);
    const addition = (roots: string[], max: number): string[] => {
      const added = roots.filter((root) => !shown.has(root)).slice(0, max);
      for (const root of added) shown.add(root);
      return added;
    };
    const first = !before && archived !== 'only';
    const waiting = first ? addition(reader.waiting(filter), WAITING_MAX) : [];
    const pinned = first ? addition(reader.pinned(filter, PINNED_MAX), PINNED_MAX) : [];

    const conversations = conversationRows(scopedDb(viewer), person, reader, [...shown]);
    res.json({
      conversations: conversations(page.roots),
      has_more: page.next !== null,
      next_cursor: page.next ? `${page.next.at},${page.next.id}` : null,
      ...(first ? { waiting_conversations: conversations(waiting), pinned_conversations: conversations(pinned) } : {}),
    });
  });

  // Two segments under `missions`, as `/:id/works` has: registered before it.
  app.get('/api/missions/groups/works', async (req, res) => {
    if (!requireAuth(req, res)) return;
    const query = GroupWorksQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ ...apiError('invalid_query', 'invalid query'), issues: issuesOf(query.error) });
      return;
    }
    const viewer = viewerFromRequest(req);
    let ids: string[] | null;
    try {
      ids = await missionsOfGroup(viewer, req.auth?.user?.id ?? null, query.data.group);
    } catch (err) {
      res.status(500).json(apiError('mission_groups_failed', 'the groups of missions could not be read', { detail: (err as Error).message }));
      return;
    }
    if (!ids) {
      res.status(404).json(apiError('mission_group_not_found', 'no such group of missions'));
      return;
    }
    const scope = scopedDb(viewer);
    const person = personOf(req);
    const reader = readConversations(viewer, liveMissions());
    const { roots, works } = reader.gathered(ids, person);
    const shownRoots = roots.slice(0, GROUP_MAX);
    const shownWorks = works.slice(0, GROUP_MAX);
    const workIds = shownWorks.map((work) => work.mission_id);
    const shape = missionRowShaper(scope, person, workIds);
    const rows = new Map<string, ShapedMissionRow>(scope.listMissionRowsByIds(workIds).map((row) => [row.id, shape(row)]));
    const titles = new Map([...new Set(shownWorks.map((work) => work.conversation_id))].map((id) => {
      const head = scope.getMission(id);
      return [id, head ? missionNameOf(head) || null : null];
    }));
    res.json({
      conversations: conversationRows(scope, person, reader, shownRoots)(shownRoots),
      works: shownWorks.map(({ mission_id, ...work }) => ({
        ...work, mission: rows.get(mission_id) ?? null, conversation_title: titles.get(work.conversation_id) ?? null,
      })),
      truncated: roots.length > shownRoots.length || works.length > shownWorks.length,
    });
  });

  app.get('/api/missions/:id/works', (req, res) => {
    if (!requireAuth(req, res)) return;
    const query = WorksQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ ...apiError('invalid_query', 'invalid query'), issues: issuesOf(query.error) });
      return;
    }
    const viewer = viewerFromRequest(req);
    const scope = scopedDb(viewer);
    const head = scope.getMission(req.params.id);
    if (!head) {
      res.status(404).json(apiError('mission_not_found', 'mission not found'));
      return;
    }
    const { limit, before } = query.data;
    const all = readConversations(viewer, liveMissions()).works(head.id);
    const rest = before ? all.filter((work) => isAfter(work, before)) : all;
    const page = rest.slice(0, limit);
    const last = page.at(-1);
    const ids = page.map((work) => work.mission_id);
    const shape = missionRowShaper(scope, personOf(req), ids);
    const rows = new Map<string, ShapedMissionRow>(scope.listMissionRowsByIds(ids).map((row) => [row.id, shape(row)]));
    res.json({
      works: page.map(({ mission_id, ...work }) => ({ ...work, mission: rows.get(mission_id) ?? null })),
      total: all.length,
      has_more: rest.length > page.length,
      next_cursor: last && rest.length > page.length ? `${last.state},${last.last_activity_at},${last.id}` : null,
    });
  });
}
