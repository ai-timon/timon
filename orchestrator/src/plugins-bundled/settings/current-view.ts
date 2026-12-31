/**
 * The page each person is looking at, as their browser tabs report it — what
 * the screen tools read when an agent names no view.
 *
 * Kept in memory only: it is true for as long as the tab says so, and a
 * restarted daemon learns it again at the next beat. Kept per account: an agent
 * reads the page of the account it acts for, and only when that person drives
 * its mission (a conversation of theirs, or a call with it).
 */
import type { Router } from 'express';
import { z } from 'zod';
import { dbApi } from '../../db.js';
import { missionInCall } from '../../plugins/voice-facade.js';
import { forbidden, isPersonAuth } from '../../users/identity.js';
import { apiError } from '../../api-error.js';
import { ViewPath } from './widget-model.js';

/** A tab beats every minute, and a hidden one is throttled to about that. */
export const CURRENT_VIEW_TTL_MS = 5 * 60_000;
/** Beyond, the tab unheard of the longest is dropped. */
const MAX_TABS = 16;
const WEEK_MS = 7 * 24 * 3_600_000;

export type CurrentView = { view: string; project: string | null };

type Tab = { view: string | null; project: string | null; focusedAt: number; seenAt: number };

const accounts = new Map<string, Map<string, Tab>>();

const TabId = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);
const Report = z.union([
  z.object({ tab: TabId, gone: z.literal(true) }).strict(),
  z.object({
    tab: TabId,
    /** `null`: a page with no arrangement of its own to name. */
    view: ViewPath.nullable(),
    project: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/).nullable(),
    /** An age, not a date: the browser's clock is not the daemon's. `null`: never focused. */
    focusedAgoMs: z.number().int().min(0).nullable(),
  }).strict(),
]);
export type CurrentViewReport = z.infer<typeof Report>;

export function reportCurrentView(userId: string, report: CurrentViewReport, now = Date.now()): void {
  const tabs = accounts.get(userId) ?? new Map<string, Tab>();
  tabs.delete(report.tab);
  if (!('gone' in report)) {
    tabs.set(report.tab, {
      view: report.view,
      project: report.project,
      focusedAt: report.focusedAgoMs === null ? 0 : now - Math.min(report.focusedAgoMs, WEEK_MS),
      seenAt: now,
    });
    // Insertion order is report order: the first key is the one unheard of the longest.
    for (const key of tabs.keys()) {
      if (tabs.size <= MAX_TABS) break;
      tabs.delete(key);
    }
  }
  if (tabs.size) accounts.set(userId, tabs);
  else accounts.delete(userId);
}

/** The page of the tab focused last, among those still beating. `null`: unknown. */
export function currentViewOf(userId: string, now = Date.now()): CurrentView | null {
  let best: Tab | null = null;
  for (const tab of accounts.get(userId)?.values() ?? []) {
    if (now - tab.seenAt > CURRENT_VIEW_TTL_MS) continue;
    if (!best || tab.focusedAt > best.focusedAt || (tab.focusedAt === best.focusedAt && tab.seenAt > best.seenAt)) best = tab;
  }
  return best?.view ? { view: best.view, project: best.project } : null;
}

/** The person's page, for a mission they are driving. Never for one running unattended. */
export function attendedView(caller: { owner: { id: string }; mission: { id: string } | null }): CurrentView | null {
  const { mission } = caller;
  if (!mission || !(dbApi.missionAttended(mission.id) || missionInCall(mission.id))) return null;
  return currentViewOf(caller.owner.id);
}

export function registerCurrentViewRoutes(app: Router): void {
  // Only the person's own browser says where they are: never an agent, never the daemon token.
  app.put('/api/current-view', (req, res) => {
    const auth = req.auth;
    if (!auth) { res.status(401).json({ error: 'unauthorized' }); return; }
    if (!isPersonAuth(auth) || !auth.user) {
      forbidden(req, res, { kind: 'scope', reason: 'the current page is reported by a signed-in browser' });
      return;
    }
    const body = Report.safeParse(req.body ?? {});
    if (!body.success) { res.status(400).json(apiError('invalid_request', 'invalid_request')); return; }
    reportCurrentView(auth.user.id, body.data);
    res.json({ ok: true });
  });
}
