import type { ComponentProps } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';

interface Turn { id: string; text: string; removing?: boolean }

export interface QueuedTurnsPanelProps extends ComponentProps<'ul'> {
  turns: readonly Turn[];
  /** Restore the text in the controlled composer and focus it. */
  onEdit: (turn: Turn) => void;
  onRemove: (turn: Turn) => void;
}

export function QueuedTurnsPanel({ turns, onEdit, onRemove, className, ...props }: QueuedTurnsPanelProps) {
  if (!turns.length) return null;
  return (
    <ul {...props} aria-label={t('kitConversation.queue')} className={cn('space-y-1', className)}>
      {turns.map(turn => (
        <li key={turn.id} className={cn('flex flex-wrap items-center gap-2 rounded-kit-card bg-kit-surface-1 px-3 py-2 text-kit-body text-kit-foreground-2',
          turn.removing ? 'motion-safe:animate-out motion-safe:fade-out motion-safe:duration-kit-fast' : 'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base')}>
          <span className="min-w-0 flex-auto truncate">{turn.text}</span>
          <div className="ml-auto flex gap-4">
            <Button size="sm" variant="ghost" disabled={turn.removing} onClick={() => onEdit(turn)}
              aria-label={t('kitConversation.editTurn', { text: turn.text })}>{t('kitConversation.edit')}</Button>
            <Button size="sm" variant="ghost" disabled={turn.removing} onClick={() => onRemove(turn)}
              aria-label={t('kitConversation.removeTurn', { text: turn.text })}>{t('kitConversation.remove')}</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
