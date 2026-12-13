'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PinOff, SquareArrowOutUpRight } from 'lucide-react';
import { BoardCard } from '@/components/board-card';
import { ChatLink } from '@/components/chat/chat-link';
import { rememberAgentLabels, useAgentLabels } from '@/lib/agent-label';
import { chatHref } from '@/lib/chat-island-params';
import { t } from '@/lib/i18n';
import { formatDate, formatDateTime, formatNumber } from '@/lib/intl';
import { useKanbanFilters } from '@/lib/kanban-filters-context';
import { setMissionPinned } from '@/lib/mission-pin';
import { missionDisplayTitle } from '@/lib/mission-title';
import { requestNavigation } from '@/lib/navigate-proposals';
import { filterPinnedMissions, pinnedMissionsQuery, type PinnedMission } from '@/lib/pinned-missions';
import type { ClientRealtime } from '@/lib/plugin-host/realtime';
import { sharedGet } from '@/lib/shared-read';
import { KanbanColumnEmpty, KanbanColumnHeader } from './kanban-column-header';

const ICON_BUTTON = 'inline-flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-foreground/[0.06] hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100';

type AgentRow = { name: string; project?: string | null; display_name?: string | null };

/**
 * The Kanban "Pinned missions" column, beside the TO DO notebook: the missions
 * the person pinned to come back to (a review worth rereading, a decision, a
 * mission to fork from), across every project, open or closed. Pinning stays
 * where it was, in a mission's menu in the chat; this column only gathers the
 * pins where the next work is planned. A click opens the mission.
 *
 * Like the TO DO column, an occupant of `kanban.column` that paints its own
 * frame, and not a task status: nothing is dragged to or from it.
 */
export function KanbanPinnedColumn({ realtime }: { realtime: ClientRealtime }) {
  const filters = useKanbanFilters();
  const labelOf = useAgentLabels();
  const [rows, setRows] = useState<PinnedMission[]>([]);
  const [projectByAgent, setProjectByAgent] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [loading, setLoading] = useState(true);
  const query = pinnedMissionsQuery(filters);

  // Only the latest answer lands, as in the TO DO column.
  const latest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const [missions, agents] = await Promise.all([
        fetch(`/api/ui/missions?${query}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { missions: [] })) as Promise<{ missions?: PinnedMission[] }>,
        sharedGet('/api/ui/agents').then((r) => (r.ok ? r.json() : { agents: [] })) as Promise<{ agents?: AgentRow[] }>,
      ]);
      if (turn !== latest.current) return;
      setRows(missions.missions ?? []);
      const list = agents.agents ?? [];
      rememberAgentLabels(list);
      setProjectByAgent(new Map(list.map((a) => [a.name, a.project ?? null])));
    } catch {
      // Silent: a broken API must not break the task board.
    } finally {
      if (turn === latest.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    // A pin, an unpin, an archive or a deletion, from any screen of the person.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = realtime.subscribe('mission-pins.changed', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { void load(); }, 150);
    });
    void load();
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [load, realtime]);

  const items = useMemo(
    () => filterPinnedMissions(rows, filters.q, (m) => ({ agent: labelOf(m.agent_name), project: projectByAgent.get(m.agent_name) ?? null })),
    [rows, filters.q, labelOf, projectByAgent],
  );

  const unpin = async (id: string) => {
    // Gone at once; a refusal brings it back with the reload.
    setRows((prev) => prev.filter((m) => m.id !== id));
    await setMissionPinned(id, false);
    await load();
  };

  const label = t('kanbanPage.columns.pinned');
  return (
    <section aria-label={label} className="timon-island flex min-h-0 flex-1 flex-col">
      <KanbanColumnHeader label={label} count={loading ? '…' : formatNumber(items.length)} dotClass="bg-primary/70" />
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden p-2 pb-6 [mask-image:linear-gradient(to_bottom,#000_calc(100%-28px),transparent)]">
        {items.length === 0 ? (
          <KanbanColumnEmpty>
            {loading ? t('kanbanPage.columns.pinnedLoading') : t('kanbanPage.columns.pinnedEmpty')}
          </KanbanColumnEmpty>
        ) : (
          items.map((m) => {
            const href = chatHref(m.agent_name, m.id);
            const title = missionDisplayTitle(m, t('missionRail.emptyTitle'));
            const project = projectByAgent.get(m.agent_name) ?? null;
            const at = m.last_event_at ?? m.started_at;
            return (
              <BoardCard
                key={m.id}
                data-pinned-mission={m.id}
                title={title}
                onOpen={() => requestNavigation(href)}
                identity={<span className="truncate text-[12.5px] font-semibold">{labelOf(m.agent_name)}</span>}
                meta={(
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[12px] text-muted-foreground">
                    {project && <span className="truncate">{project}</span>}
                    <span title={formatDateTime(at)}>{formatDate(at)}</span>
                    {m.status === 'running' && <span>{t('kanbanPage.card.running')}</span>}
                  </span>
                )}
                actions={(
                  <>
                    <button
                      type="button"
                      title={t('kanbanPage.columns.pinnedUnpin')}
                      aria-label={t('kanbanPage.columns.pinnedUnpin')}
                      onClick={() => { void unpin(m.id); }}
                      className={ICON_BUTTON}
                    >
                      <PinOff className="size-3.5" aria-hidden />
                    </button>
                    <ChatLink
                      href={href}
                      title={t('kanbanPage.card.openMission')}
                      aria-label={t('kanbanPage.card.openMission')}
                      className={ICON_BUTTON}
                    >
                      <SquareArrowOutUpRight className="size-3.5" aria-hidden />
                    </ChatLink>
                  </>
                )}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
