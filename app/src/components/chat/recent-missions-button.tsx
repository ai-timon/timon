'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Menu } from 'lucide-react';
import { AnchoredPopover } from '@/components/anchored-popover';
import { t } from '@/lib/i18n';
import { sharedGet } from '@/lib/shared-read';
import { MissionRail } from './mission-rail';
import type { MissionSummary } from './chat-types';

const RECENT_LIMIT = 15;

export function RecentMissionsButton({ agent, missionId, thinking, onPick, composerRef, className }: {
  agent: string;
  missionId: string | null;
  thinking: boolean;
  onPick: (id: string, permId?: string | null) => void;
  composerRef: RefObject<HTMLElement | null>;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = t('chatPage.openMissions');

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        title={label}
        onClick={() => setOpen((value) => !value)}
      >
        <Menu aria-hidden className="size-4" />
      </button>
      <AnchoredPopover
        id={id}
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={trigger}
        verticalAnchorRef={composerRef}
        placement="above"
        label={t('chatPage.missionsPanel')}
        focusOnOpen
        className="overflow-hidden"
      >
        {open && <RecentMissions
          agent={agent}
          missionId={missionId}
          thinking={thinking}
          onPick={(id, permId) => {
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
            onPick(id, permId);
          }}
        />}
      </AnchoredPopover>
    </>
  );
}

function RecentMissions({ agent, missionId, thinking, onPick }: {
  agent: string;
  missionId: string | null;
  thinking: boolean;
  onPick: (id: string, permId?: string | null) => void;
}) {
  const [missions, setMissions] = useState<MissionSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const query = new URLSearchParams({ agent, limit: String(RECENT_LIMIT) });
    void sharedGet(`/api/ui/missions?${query}`, { signal: request.signal }).then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { missions } = await response.json() as { missions: MissionSummary[] };
      if (!request.signal.aborted) setMissions(missions.slice(0, RECENT_LIMIT));
    }).catch(() => {
      if (!request.signal.aborted) setFailed(true);
    });
    return () => request.abort();
  }, [agent, attempt]);

  return failed ? (
    <button type="button" className="m-1.5 rounded-md p-2 text-left text-xs hover:bg-muted" onClick={() => {
      setFailed(false);
      setAttempt((value) => value + 1);
    }}>
      {t('chatPage.retryLoad')}
    </button>
  ) : (
    <MissionRail recent agentId={agent} currentMissionId={missionId} thinking={thinking} missions={missions ?? []} loading={missions === null} onPick={onPick} />
  );
}
