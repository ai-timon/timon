'use client';

import type { ReactElement } from 'react';
import { Pin } from 'lucide-react';

import { Button } from '@/components/kit/actions';
import { t } from '@/lib/i18n';
import { useIslandBus } from '@/lib/island-bus';
import { setPhonePanel } from '@/lib/phone-bar';
import { pinnedMessagesShown, togglePinnedMessages } from '@/lib/pinned-messages-island';

/**
 * Shows the pinned messages beside the conversation, or puts them away. Nothing
 * to open them in, no button. `missionId`: the conversation it names, null to
 * follow the page's. `sheet`: in the sheet of a phone's top bar, where it is one
 * line of the list.
 */
export function PinnedMessagesButton({ missionId, sheet = false }: { missionId: string | null; sheet?: boolean }): ReactElement | null {
  const bus = useIslandBus();
  if (!bus.present) return null;
  const toggle = () => {
    if (sheet) setPhonePanel(null);
    togglePinnedMessages(bus, missionId);
  };
  return (
    <Button
      variant={sheet ? 'ghost' : 'secondary'}
      size={sheet ? 'md' : 'sm'}
      className={sheet ? 'w-full justify-start px-2' : undefined}
      icon={<Pin />}
      aria-pressed={pinnedMessagesShown(bus, missionId)}
      onClick={toggle}
    >
      {t('pinnedMessages.title')}
    </Button>
  );
}
