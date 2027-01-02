'use client';

import type { ReactElement } from 'react';
import { Image as ImageIcon, Pin } from 'lucide-react';

import { Button } from '@/components/kit/actions';
import { conversationPanelShown, GALLERY_PANEL, PINNED_PANEL, toggleConversationPanel } from '@/lib/conversation-panels';
import { t } from '@/lib/i18n';
import { useIslandBus } from '@/lib/island-bus';
import { setPhonePanel } from '@/lib/phone-bar';

/**
 * Each shows a list of the conversation beside it, or puts it away. Nothing to
 * open them in, no button. `missionId`: the conversation it names, null to
 * follow the page's. `sheet`: in the sheet of a phone's top bar, where each is
 * one line of the list.
 */
export function ConversationPanelButtons({ missionId, pins, sheet = false }: {
  missionId: string | null;
  /** They may pin messages here: a conversation read through a share has none. */
  pins: boolean;
  sheet?: boolean;
}): ReactElement | null {
  const bus = useIslandBus();
  if (!bus.present) return null;
  const buttons = [
    { panel: PINNED_PANEL, offered: pins, icon: <Pin />, label: t('pinnedMessages.title') },
    { panel: GALLERY_PANEL, offered: true, icon: <ImageIcon />, label: t('gallery.title') },
  ];
  return (
    <>
      {buttons.filter(({ offered }) => offered).map(({ panel, icon, label }) => {
        const shown = conversationPanelShown(panel, bus, missionId);
        return (
          <Button
            key={panel.key}
            // Side by side, the filled one is the one on screen.
            variant={shown && !sheet ? 'secondary' : 'ghost'}
            size={sheet ? 'md' : 'sm'}
            className={sheet ? 'w-full justify-start px-2' : undefined}
            icon={icon}
            aria-pressed={shown}
            onClick={() => {
              if (sheet) setPhonePanel(null);
              toggleConversationPanel(panel, bus, missionId);
            }}
          >
            {label}
          </Button>
        );
      })}
    </>
  );
}
