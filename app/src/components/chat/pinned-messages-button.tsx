'use client';

import type { ReactElement } from 'react';
import { Pin } from 'lucide-react';

import { Button } from '@/components/kit/actions';
import { t } from '@/lib/i18n';
import { useIslandBus } from '@/lib/island-bus';
import { setPhonePanel } from '@/lib/phone-bar';
import { openPinnedMessages } from '@/lib/pinned-messages-island';

/**
 * Opens the pinned messages beside the conversation. Nothing to open them in,
 * no button. `missionId`: the conversation it names, null to follow the page's.
 * `sheet`: in the sheet of a phone's top bar, where it is one line of the list.
 */
export function PinnedMessagesButton({ missionId, sheet = false }: { missionId: string | null; sheet?: boolean }): ReactElement | null {
  const bus = useIslandBus();
  if (!bus.present) return null;
  const open = () => {
    if (sheet) setPhonePanel(null);
    openPinnedMessages(bus, missionId);
  };
  return (
    <Button
      variant={sheet ? 'ghost' : 'secondary'}
      size={sheet ? 'md' : 'sm'}
      className={sheet ? 'w-full justify-start px-2' : undefined}
      icon={<Pin />}
      onClick={open}
    >
      {t('pinnedMessages.title')}
    </Button>
  );
}
