'use client';

import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL } from '../states';
import { ListRow } from './list-row';
import { StatePanel } from './state-panel';

export interface FeedNotification {
  id: string;
  /** Include the name and a verb describing what happened. */
  title: string;
  detail?: string;
  time: string;
  head?: ReactNode;
  /** A small secondary Button under the text, when one gesture settles it. */
  action?: ReactNode;
  unread: boolean;
  state?: 'waiting' | 'blocked';
  answered?: boolean;
}

export interface NotificationFeedProps extends Omit<ComponentProps<'div'>, 'children'> {
  items: readonly FeedNotification[];
  onOpen: (id: string) => void;
  onMarkRead: (id: string) => void;
  emptyAction?: ReactNode;
}

export function NotificationFeed({ items, onOpen, onMarkRead, emptyAction, className, ...props }: NotificationFeedProps): ReactElement {
  const rows = useMemo(() => items.filter(item => item.state !== 'waiting' || !item.answered)
    .sort((a, b) => Number(!!b.state) - Number(!!a.state)), [items]);
  const previous = useRef<Set<string> | null>(null);
  const [additions, setAdditions] = useState<FeedNotification[]>([]);
  useEffect(() => {
    const known = previous.current;
    const current = new Set(rows.map(item => item.id));
    previous.current = current;
    if (!known) return;
    const added = rows.filter(item => !known.has(item.id));
    if (added.length) setAdditions(added);
    else setAdditions(old => old.some(item => !current.has(item.id)) ? old.filter(item => current.has(item.id)) : old);
  }, [rows]);

  return (
    <div {...props} className={cn('min-w-0 p-1', className)}>
      <div aria-live="polite" aria-relevant="additions" className="sr-only">
        {additions.map(item => <p key={item.id}>{item.title}</p>)}
      </div>
      {rows.length ? (
        <ul aria-label={t('kitDisplay.notifications')} className="flex flex-col gap-0.5">
          {rows.map(item => (
            // The fill covers the row and its action: they are one notification.
            <li key={item.id} className={cn('rounded-kit-item [--kit-fill:transparent]', KIT_FILL)}>
              <ListRow title={item.title} head={item.head} subtitle={item.detail} time={item.time}
                variant={item.unread ? 'unread' : 'default'} unreadColumn="start" read={!item.unread}
                // Title and detail are the message: they wrap rather than being cut.
                className="items-start bg-transparent py-3 kit-hover:bg-transparent kit-press:bg-transparent [&_[data-secondary]]:whitespace-normal [&_[data-title]]:whitespace-normal"
                onClick={() => onOpen(item.id)} onSwipe={item.unread ? () => onMarkRead(item.id) : undefined} />
              {/* Under the text: past the padding, the dot's column and the head. */}
              {item.action && <div className="-mt-1 flex flex-wrap gap-2 pb-3 pe-3 ps-[calc(var(--kit-dot-size)+4.25rem)]">{item.action}</div>}
            </li>
          ))}
        </ul>
      ) : <StatePanel variant="empty-compact" title={t('kitDisplay.emptyFeed')} action={emptyAction} />}
    </div>
  );
}
