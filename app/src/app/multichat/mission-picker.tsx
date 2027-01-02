'use client';

import { Plus } from 'lucide-react';
import { MissionShortList } from '@/components/chat/mission-short-list';
import { t } from '@/lib/i18n';
import { useAgentLabel } from '@/lib/agent-label';

export function MissionPicker({
  agentName,
  onPick,
  onNewConversation,
}: {
  agentName: string;
  onPick: (missionId: string) => void;
  onNewConversation: () => void;
}) {
  const agentShown = useAgentLabel(agentName);

  return (
    <div className="flex h-full flex-col overflow-hidden p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
          {t('multichat.picker.title', { agent: agentShown })}
        </h3>
        <button
          type="button"
          onClick={onNewConversation}
          className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] text-primary hover:bg-primary/20"
        >
          <Plus className="size-3" /> {t('multichat.picker.new')}
        </button>
      </div>

      <MissionShortList agent={agentName} limit={12} onPick={(id) => onPick(id)} empty={t('multichat.picker.empty')} />
    </div>
  );
}
