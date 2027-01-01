'use client';

/**
 * The reads behind the missions list: the conversations page by page, the
 * groups a plugin keeps, what an unfolded group holds, and the routines' runs.
 *
 * One refresh re-reads all that is on screen. It follows the global stream,
 * with a slow poll behind it, as the chat's own list does. An answer overtaken
 * by a newer one is dropped, and a gesture made here stays painted until a read
 * that left after the daemon took it.
 */

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  NO_GROUPS, listedRows, mergeRows, readConversationPage, readGroupContent, readGroups, readWorks, refreshPages, shownGroups, unseenWaits, withChanges,
  type ConversationPage, type ConversationRow, type GroupContent, type MissionGroups, type MissionPatch, type WorkRow,
} from '@/lib/mission-list';
import { RAIL_FALLBACK_POLL_MS, RAIL_FRAMES, RAIL_REFRESH_DEBOUNCE_MS, railFrameMatters } from '@/lib/mission-rail-refresh';
import { applyMissionTitleChange, parseMissionTitleChange } from '@/lib/mission-title';
import { subscribePendingPermissionChanges } from '@/lib/pending-permission-events';
import { sharedGet } from '@/lib/shared-read';
import { sseOn } from '@/lib/sse-stream';

const PAGE = 40;
const PAGE_MAX = 100;
/** Fewer conversations than this on a first page full of routines: read on by itself. */
const ENOUGH = 15;
/** A mission the list does not know ended: it may be a work of one of its rows. Read, but rarely. */
const UNKNOWN_DEBOUNCE_MS = 3_000;

/** The missions of a project, else of an agent, else all of them. */
export type MissionListScope = { project: string | null; agent: string | null };

export type MissionListOptions = {
  /** Only this agent's conversations, in place of the whole project's. */
  onlyAgent?: string | null;
  /** Only what a person started. */
  byHand?: boolean;
  /** The groups unfolded on screen: what they hold is read, and kept current. */
  openGroups?: readonly string[];
  /** A short list: one page of this many rows, no group, no routine. */
  short?: number;
  /** Nothing is read while another view has the place. */
  paused?: boolean;
};

type Patch = { change: MissionPatch; settledAt: number | null };
type Settled = { id: string; change: MissionPatch; at: number };

/** `alone`: never the answer of a read already under way, which may have left before a gesture made here. */
async function readJson(url: string, alone = false): Promise<unknown> {
  const response = await (alone ? fetch(url, { cache: 'no-store' }) : sharedGet(url));
  if (!response.ok) throw new Error(`${url.split('?')[0]}: ${response.status}`);
  return response.json();
}

export function conversationsUrl(scope: MissionListScope, { onlyAgent, byHand, origin, limit = PAGE, before }: {
  onlyAgent?: string | null; byHand?: boolean; origin?: string; limit?: number; before?: string | null;
}): string {
  const query = new URLSearchParams({ limit: String(limit) });
  if (onlyAgent) query.set('agent', onlyAgent);
  else if (scope.project) query.set('project', scope.project);
  else if (scope.agent) query.set('agent', scope.agent);
  if (origin ?? byHand) query.set('origin', origin ?? 'user');
  if (before) query.set('before', before);
  return `/api/ui/missions/conversations?${query}`;
}

export function useMissionList(scope: MissionListScope, { onlyAgent = null, byHand = false, openGroups = [], short, paused = false }: MissionListOptions = {}) {
  const { project, agent } = scope;
  const limit = short ?? PAGE;
  const [pages, setPages] = useState<ConversationPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [groups, setGroups] = useState<MissionGroups>(NO_GROUPS);
  const [contents, setContents] = useState<Readonly<Record<string, GroupContent>>>({});
  const [routines, setRoutines] = useState<ConversationRow[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  /** Counts the refreshes that reached the screen: what a row unfolded reads again with them. */
  const [version, setVersion] = useState(0);
  const [patches, setPatches] = useState<Readonly<Record<string, Patch>>>({});

  /** Numbers every read, so an older answer never paints over a newer one. */
  const sequence = useRef(0);
  const shownSequence = useRef(0);
  /**
   * The gestures the daemon took. They are written into the rows themselves,
   * since a row far down the list is not read again, and once more into an
   * answer that left before them.
   */
  const settled = useRef<Settled[]>([]);
  const withSettled = useCallback((rows: readonly ConversationRow[], since: number): ConversationRow[] => {
    const late: Record<string, MissionPatch> = {};
    for (const { id, change, at } of settled.current) if (at >= since) late[id] = { ...late[id], ...change };
    return withChanges(rows, (id) => late[id]);
  }, []);
  const read = useCallback((url: string) => readJson(url, settled.current.length > 0), []);
  const scopeKey = `${project ?? ''}\n${onlyAgent ?? (project ? '' : agent ?? '')}\n${byHand}\n${limit}`;
  const currentScope = useRef(scopeKey);

  const [shownScope, setShownScope] = useState(scopeKey);
  if (shownScope !== scopeKey) {
    setShownScope(scopeKey);
    setPages(null);
    setRoutines([]);
    setFailed(false);
    setMoreFailed(false);
  }

  const loaded = pages?.rows.length ?? 0;
  const refresh = useEffectEvent(async () => {
    if (paused) return;
    const seq = ++sequence.current;
    currentScope.current = scopeKey;
    const size = short ?? Math.min(PAGE_MAX, Math.max(PAGE, loaded));
    const query = { onlyAgent, byHand };
    const [page, groupsRead, runs] = await Promise.allSettled([
      read(conversationsUrl({ project, agent }, { ...query, limit: size })),
      short ? Promise.resolve(null) : read('/api/ui/missions/groups'),
      short || byHand ? Promise.resolve(null) : read(conversationsUrl({ project, agent }, { ...query, origin: 'routine', limit: PAGE_MAX })),
    ]);
    if (currentScope.current !== scopeKey || seq < shownSequence.current) return;
    shownSequence.current = seq;
    if (page.status === 'fulfilled') {
      const top = readConversationPage(page.value);
      setFailed(false);
      setPages((before) => changePages(refreshPages(before, top, size), (rows) => withSettled(rows, seq)));
    } else setFailed(true);
    if (!short) {
      // A daemon that cannot give the groups leaves the plain list, and says so.
      setGroups(groupsRead.status === 'fulfilled' ? readGroups(groupsRead.value) : (before) => ({ ...before, failing: ['*'] }));
    }
    if (runs.status === 'fulfilled' && runs.value) setRoutines(withSettled(readConversationPage(runs.value).rows, seq));
    setPatches((before) => {
      const kept = Object.entries(before).filter(([, patch]) => patch.settledAt === null || patch.settledAt >= seq);
      return kept.length === Object.keys(before).length ? before : Object.fromEntries(kept);
    });
    setVersion((n) => n + 1);
  });

  /** Every row read so far. */
  const known = useMemo(() => (pages ? mergeRows(pages.rows, pages.apart) : []), [pages]);
  const matters = useEffectEvent((kind: string, data: string) => railFrameMatters(kind, data, known));
  const renamed = useEffectEvent((data: string) => {
    const change = parseMissionTitleChange(data);
    if (change) setPages((before) => before && changePages(before, (rows) => [...applyMissionTitleChange(rows, change)]));
  });

  const wake = useRef<(delay: number) => void>(() => {});
  useEffect(() => {
    if (paused) return;
    void refresh();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let due = 0;
    const soon = (delay: number) => {
      const at = Date.now() + delay;
      if (timer !== null && due <= at) return;
      if (timer !== null) clearTimeout(timer);
      due = at;
      timer = setTimeout(() => { timer = null; void refresh(); }, delay);
    };
    wake.current = soon;
    const offs = [
      ...RAIL_FRAMES.map((kind) => sseOn(kind, (event) => {
        if (matters(kind, String(event.data))) soon(RAIL_REFRESH_DEBOUNCE_MS);
        else if (kind !== 'event') soon(UNKNOWN_DEBOUNCE_MS);
      })),
      subscribePendingPermissionChanges(() => soon(RAIL_REFRESH_DEBOUNCE_MS)),
      sseOn('mission_groups_changed', () => soon(RAIL_REFRESH_DEBOUNCE_MS)),
      sseOn('mission_title_changed', (event) => renamed(String(event.data))),
    ];
    const poll = setInterval(() => { void refresh(); }, RAIL_FALLBACK_POLL_MS);
    return () => {
      for (const off of offs) off();
      clearInterval(poll);
      if (timer !== null) clearTimeout(timer);
      wake.current = () => {};
    };
  }, [scopeKey, paused]);

  const loadMore = useEffectEvent(async () => {
    const before = pages?.next;
    if (!before || loadingMore || paused) return;
    const since = sequence.current;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = readConversationPage(await read(conversationsUrl({ project, agent }, { onlyAgent, byHand, limit: PAGE, before })));
      if (currentScope.current === scopeKey) setPages((shown) => shown && {
        ...shown,
        rows: mergeRows(shown.rows, withSettled(page.rows, since)),
        // A cursor that does not move would be read for ever.
        next: page.next === before ? null : page.next,
      });
    } catch {
      if (currentScope.current === scopeKey) setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  });
  const more = useCallback(() => { void loadMore(); }, []);

  // A project whose routines run all day would open on a page with nothing else.
  const conversations = pages?.rows.filter((row) => row.origin !== 'routine').length ?? 0;
  const thin = !short && pages?.next != null && conversations < ENOUGH && loaded < PAGE_MAX * 3 && !moreFailed;
  useEffect(() => { if (thin && !loadingMore) void loadMore(); }, [thin, loadingMore, loaded]);

  const rows = useMemo(() => applyPatches(known, patches), [known, patches]);
  const runs = useMemo(() => applyPatches(routines, patches), [routines, patches]);

  // What an open group holds; and of a folded one, only if something in it
  // waits that no row shows yet: it has to head the list all the same.
  const open = new Set(openGroups);
  const wanted = short ? [] : shownGroups(groups, rows, { project, agent })
    .filter((group) => open.has(group.id) || unseenWaits(group, known).length > 0).map((group) => group.id);
  const wantedKey = wanted.join('\n');
  useEffect(() => {
    if (!wantedKey || paused) return;
    let current = true;
    const since = sequence.current;
    for (const id of wantedKey.split('\n')) {
      read(`/api/ui/missions/groups/works?${new URLSearchParams({ group: id })}`).then(
        (body) => {
          if (!current) return;
          const content = readGroupContent(body);
          setContents((before) => ({ ...before, [id]: { ...content, conversations: withSettled(content.conversations, since) } }));
        },
        () => { if (current) setContents((before) => (before[id] ? before : { ...before, [id]: { conversations: [], works: [], truncated: true } })); },
      );
    }
    return () => { current = false; };
  }, [wantedKey, version, paused, read, withSettled]);
  // The wanted groups alone: the content of a group folded since is read no
  // more, and would go on showing a wait that was answered.
  const shownContents = useMemo((): Readonly<Record<string, GroupContent>> => Object.fromEntries(wantedKey.split('\n').flatMap((id) => {
    const content = contents[id];
    return content ? [[id, { ...content, conversations: applyPatches(content.conversations, patches) }]] : [];
  })), [contents, patches, wantedKey]);

  const reload = useCallback(() => wake.current(0), []);
  /** Paints a gesture at once; the answer says what to do with it. */
  const patch = useCallback((id: string, change: MissionPatch) => {
    setPatches((before) => ({ ...before, [id]: { change: { ...before[id]?.change, ...change }, settledAt: null } }));
    return {
      done: () => {
        settled.current.push({ id, change, at: sequence.current });
        const write = (rows: readonly ConversationRow[]) => withChanges(rows, (row) => (row === id ? change : undefined));
        setPages((before) => before && changePages(before, write));
        setRoutines(write);
        setContents((before) => Object.fromEntries(Object.entries(before).map(([group, content]) => [group, { ...content, conversations: write(content.conversations) }])));
        setPatches((before) => (before[id] ? { ...before, [id]: { ...before[id], settledAt: sequence.current } } : before));
        wake.current(0);
      },
      undo: () => setPatches((before) => { const { [id]: _dropped, ...rest } = before; return rest; }),
    };
  }, []);

  return {
    rows, groups, contents: shownContents, routines: runs, version,
    /** Nothing read yet. */
    loading: pages === null && !failed,
    failed: pages === null && failed,
    hasMore: pages?.next != null, loadingMore, moreFailed, loadMore: more,
    reload, patch,
  };
}

export type MissionListReads = ReturnType<typeof useMissionList>;

const changePages = (pages: ConversationPage, change: (rows: readonly ConversationRow[]) => ConversationRow[]): ConversationPage =>
  ({ ...pages, rows: change(pages.rows), apart: change(pages.apart) });

const applyPatches = (rows: readonly ConversationRow[], patches: Readonly<Record<string, Patch>>): ConversationRow[] =>
  listedRows(withChanges(rows, (id) => patches[id]?.change));

/** What one conversation started, read while its row is unfolded. */
export function useWorks(missionId: string, open: boolean, version: number): { works: WorkRow[] | null; failed: boolean } {
  const [state, setState] = useState<{ works: WorkRow[] | null; failed: boolean }>({ works: null, failed: false });
  useEffect(() => {
    if (!open) return;
    let current = true;
    void (async () => {
      const all: WorkRow[] = [];
      let before: string | null = null;
      do {
        const query: URLSearchParams = new URLSearchParams({ limit: '200', ...(before ? { before } : {}) });
        const page = readWorks(await readJson(`/api/ui/missions/${encodeURIComponent(missionId)}/works?${query}`));
        all.push(...page.works);
        before = page.next;
      } while (before && all.length < 1_000);
      if (current) setState({ works: all, failed: false });
    })().catch(() => { if (current) setState((shown) => ({ ...shown, failed: true })); });
    return () => { current = false; };
  }, [missionId, open, version]);
  return state;
}
