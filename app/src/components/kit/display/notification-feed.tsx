'use client';

import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { ListRow } from './list-row';
import { StatePanel } from './state-panel';

export interface FeedNotification {
  id: string;
  /** Include the name and a verb describing what happened. */
  title: string;
  detail?: string;
  time: string;
  head?: ReactNode;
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
        <ul aria-label={t('kitDisplay.notifications')}>
          {rows.map(item => (
            <li key={item.id}>
              <ListRow title={item.title} head={item.head} subtitle={item.detail} time={item.time}
                variant={item.unread ? 'unread' : 'default'} read={!item.unread}
                onClick={() => onOpen(item.id)} onSwipe={item.unread ? () => onMarkRead(item.id) : undefined} />
            </li>
          ))}
        </ul>
      ) : <StatePanel variant="empty-compact" title={t('kitDisplay.emptyFeed')} action={emptyAction} />}
    </div>
  );
}
