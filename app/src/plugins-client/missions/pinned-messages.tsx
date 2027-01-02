'use client';

/**
 * The messages the person pinned in a conversation: who said it, when, and its
 * opening words. A click goes back to the message, the cross unpins it. One
 * list for two places, which carry its title: the island the chat's button
 * opens (`lib/conversation-panels.ts`) and a widget.
 */

import { useEffect, useRef, type ReactElement } from 'react';
import { X } from 'lucide-react';

import { humanSpeaker } from '@/components/chat/human-speaker';
import { plainTextOf } from '@/components/chat/message-actions';
import { Button, IconButton } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { KIT_FILL, KIT_FOCUS_INSET } from '@/components/kit/states';
import { useMe } from '@/hooks/use-me';
import { useAgentLabel } from '@/lib/agent-label';
import { actingUser } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { formatDateTime, formatRelativeTime } from '@/lib/intl';
import { mdToSafeHtml } from '@/lib/markdown';
import { loadMessagePins, setMessagePinned, useMessagePins, type MessagePins, type PinnedMessage } from '@/lib/message-pins';
import { PanelNote, usePanelConversation } from './conversation-panel';

export function PinnedMessages(): ReactElement {
  const { missionId, later, none, show } = usePanelConversation();
  const state = useMessagePins(missionId);
  useEffect(() => { if (missionId && later) void loadMessagePins(missionId); }, [missionId, later]);

  // The cross that had the focus leaves with its row: the next one takes it,
  // else the last, else the panel. A row still there has kept it.
  const panel = useRef<HTMLDivElement>(null);
  const unpinnedRow = useRef<number | null>(null);
  useEffect(() => {
    const row = unpinnedRow.current;
    unpinnedRow.current = null;
    if (row === null || document.activeElement !== document.body) return;
    const crosses = panel.current?.querySelectorAll<HTMLElement>('li > button:last-child') ?? [];
    (crosses[Math.min(row, crosses.length - 1)] ?? panel.current)?.focus();
  }, [state]);
  const unpin = (mission: string, eventId: number, row: number | null) => {
    unpinnedRow.current = row;
    void setMessagePinned(mission, eventId, false);
  };

  const body = () => {
    if (none !== false) return none && <PanelNote text={t('pinnedMessages.noConversation')} />;
    if (missionId === null) return <PanelNote text={t('pinnedMessages.empty')} />;
    if (state === null) return null;
    if (state === 'refused') return <PanelNote text={t('pinnedMessages.unavailable')} />;
    if (state === 'failed') {
      const retry = <Button variant="link" onClick={() => void loadMessagePins(missionId)}>{t('chatPage.retryLoad')}</Button>;
      return <PanelNote text={t('pinnedMessages.loadFailed')} action={retry} />;
    }
    if (state.pins.length === 0) return <PanelNote text={t('pinnedMessages.empty')} />;
    return <PinList held={state} onShow={(eventId) => show(state.agent, missionId, eventId)} onUnpin={(eventId, row) => unpin(missionId, eventId, row)} />;
  };

  return <div ref={panel} tabIndex={-1} className="h-full min-h-0 overflow-y-auto px-2 pb-4 pt-2 text-kit-foreground outline-none">{body()}</div>;
}

/** The words as read in the thread: an agent writes Markdown, a person plain text. No words: a picture sent alone. */
function wordsOf({ role, text }: PinnedMessage): string {
  return (role === 'agent' && plainTextOf(mdToSafeHtml(text))) || text || t('chatMedia.image');
}

function PinList({ held, onShow, onUnpin }: {
  held: MessagePins;
  onShow: (eventId: number) => void;
  onUnpin: (eventId: number, row: number | null) => void;
}): ReactElement {
  const agent = useAgentLabel(held.agent);
  const human = humanSpeaker(held.owner, actingUser(useMe()))?.name ?? '';
  return (
    <ul className="flex flex-col gap-1">
      {held.pins.map((pin, row) => (
        <li key={pin.eventId} className="flex min-w-0 items-start gap-1">
          <button
            type="button"
            onClick={() => onShow(pin.eventId)}
            title={t('chatPage.replyGoTo')}
            className={cn(
              'min-w-0 flex-1 rounded-kit-item px-3 py-2 text-start [--kit-fill:transparent]',
              KIT_FILL, KIT_FOCUS_INSET,
            )}
          >
            <span className="flex min-w-0 items-baseline gap-2 text-kit-small text-kit-muted-foreground">
              <span className="truncate font-semibold text-kit-foreground-2">{pin.role === 'agent' ? agent : human}</span>
              <time dateTime={new Date(pin.at).toISOString()} title={formatDateTime(pin.at)} className="shrink-0">
                {formatRelativeTime(pin.at)}
              </time>
            </span>
            <span dir="auto" className="mt-0.5 line-clamp-3 text-kit-ui text-kit-foreground [overflow-wrap:anywhere]">{wordsOf(pin)}</span>
          </button>
          <IconButton
            size="sm"
            className="mt-1"
            icon={<X />}
            aria-label={t('missionRail.unpin')}
            // No click count: pressed from the keyboard, which needs its place back.
            onClick={(e) => onUnpin(pin.eventId, e.detail === 0 ? row : null)}
          />
        </li>
      ))}
    </ul>
  );
}
