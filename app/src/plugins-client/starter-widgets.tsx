'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MissionShortList } from '@/components/chat/mission-short-list';
import { chatMissionHref } from '@/lib/chat-island-params';
import { t } from '@/lib/i18n';

/** Conversations the recent-missions tile of the cockpit shows. */
const RECENT_MISSIONS_SHOWN = 12;

export function RecentMissions() {
  const router = useRouter();
  return (
    <div className="flex h-full flex-col">
      <MissionShortList
        agent={null}
        limit={RECENT_MISSIONS_SHOWN}
        onPick={(id) => router.push(chatMissionHref(id))}
        empty={<Link href="/missions" className="underline">{t('starterWidgets.missionsEmpty')}</Link>}
      />
    </div>
  );
}
