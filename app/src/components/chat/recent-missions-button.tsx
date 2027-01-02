'use client';

import { useId, useRef, useState, type RefObject } from 'react';
import { Menu } from 'lucide-react';
import { AnchoredPopover } from '@/components/anchored-popover';
import { t } from '@/lib/i18n';
import { MissionShortList } from './mission-short-list';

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
        {open && <MissionShortList
          agent={agent}
          limit={RECENT_LIMIT}
          currentMissionId={missionId}
          thinking={thinking}
          empty={t('missionRail.noMissions')}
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
