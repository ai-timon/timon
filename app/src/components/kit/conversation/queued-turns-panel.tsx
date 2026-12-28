import type { ComponentProps } from 'react';
import { Pencil, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { KIT_FILL } from '../states';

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
    <div className={cn('space-y-1.5 rounded-kit-card bg-kit-surface-1 p-3', className)}>
      <div aria-hidden="true" className="flex items-baseline justify-between gap-3 px-1 pb-1 text-kit-ui font-semibold text-kit-foreground">
        <span className="shrink-0 tabular-nums">{t('kitConversation.queued', { count: turns.length })}</span>
        <span className="truncate text-kit-micro text-kit-muted-foreground">{t('kitConversation.queuedNote')}</span>
      </div>
      <ul {...props} aria-label={t('kitConversation.queue')} className="space-y-1.5">
        {turns.map((turn, i) => (
          <li key={turn.id} className={cn(KIT_FILL, 'flex h-10 items-center gap-2.5 rounded-kit-item pl-2 pr-1 text-kit-ui font-normal text-kit-foreground-2 [--kit-fill:transparent] kit-coarse:h-kit-touch-target',
            turn.removing ? 'motion-safe:animate-out motion-safe:fade-out motion-safe:duration-kit-fast' : 'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base')}>
            <span aria-hidden="true" className="w-4 shrink-0 text-center text-kit-micro font-[650] tabular-nums text-kit-muted-foreground">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate" title={turn.text}>{turn.text}</span>
            <span className="flex shrink-0 gap-0.5">
              <IconButton size="sm" disabled={turn.removing} onClick={() => onEdit(turn)} icon={<Pencil />}
                aria-label={t('kitConversation.editTurn', { text: turn.text })} />
              <IconButton size="sm" disabled={turn.removing} onClick={() => onRemove(turn)} icon={<X />}
                aria-label={t('kitConversation.removeTurn', { text: turn.text })} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
