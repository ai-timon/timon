'use client';

/**
 * The last conversations where there is room for a few: the composer's popup,
 * an empty chat of Multichat, the cockpit. The lines of the missions list,
 * without its sections; what waits for the person still comes first.
 */

import { useMemo, type ReactElement, type ReactNode } from 'react';
import { useAgentIdentities } from '@/components/agent-avatar';
import { Button } from '@/components/kit/actions';
import { useMe } from '@/hooks/use-me';
import { useProjectMeta } from '@/hooks/use-project-meta';
import { actingUser } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { waitingFirst } from '@/lib/mission-list';
import { MissionRow, MissionRowHostProvider } from './mission-row';
import { useMissionList } from './use-mission-list';

export function MissionShortList({ agent, limit, currentMissionId = null, thinking, onPick, empty }: {
  /** One agent's conversations; null = every one the person may see. */
  agent: string | null;
  limit: number;
  currentMissionId?: string | null;
  thinking?: boolean;
  onPick: (id: string, actionId?: string | null) => void;
  /** What an empty list offers. */
  empty: ReactNode;
}): ReactElement {
  const { agents, identityOf } = useAgentIdentities();
  const projects = useProjectMeta();
  const viewer = actingUser(useMe());
  const reads = useMissionList({ project: null, agent }, { short: limit });
  const rows = useMemo(() => waitingFirst(reads.rows).slice(0, limit), [reads.rows, limit]);
  if (reads.failed) return (
    <div role="status" className="flex flex-col items-start gap-2 p-3 text-kit-small text-kit-muted-foreground">
      {t('missionList.failedToLoad')}
      <Button size="sm" onClick={reads.reload}>{t('missionList.retry')}</Button>
    </div>
  );
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-1.5" aria-busy={reads.loading}>
      {reads.loading ? <p role="status" className="px-2 py-3 text-kit-small text-kit-muted-foreground">{t('missionRail.listLoading')}</p>
        : rows.length === 0 ? <div className="px-2 py-3 text-kit-small text-kit-muted-foreground">{empty}</div> : (
          <MissionRowHostProvider value={{
            identityOf, agentId: agent ?? '', currentMissionId, openConversationId: null, thinking,
            project: agents.find((one) => one.name === agent)?.project ?? null,
            projectName: (slug) => projects.get(slug)?.name || slug,
            showAvatar: true, viewer, version: reads.version, onPick,
          }}>
            {rows.map((row) => <MissionRow key={row.id} mission={row} dated attention={row.conversation.waiting.length > 0} where="recent" />)}
          </MissionRowHostProvider>
        )}
    </div>
  );
}
