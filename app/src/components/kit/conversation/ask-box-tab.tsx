import type { ComponentProps } from 'react';
import { X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';
import { HeadSlot, type Recipient } from './ask-box-picker';

/** What the box folds into once the message has left: it waits, then says the answer is there. It never reopens by itself. */
export function AskBoxTab({ recipient, answer, onOpen, onClose, className, ...props }: ComponentProps<'div'> & {
  recipient: Recipient; answer?: boolean | string; onOpen: () => void; onClose: () => void;
}) {
  return (
    <div {...props} className={cn('fixed right-4 z-50 flex h-10 max-w-[min(320px,calc(100%-2rem))] items-center rounded-kit-chip bg-kit-surface-3 pr-1.5 shadow-kit-2 animate-in fade-in duration-kit-slow motion-safe:zoom-in-95 kit-coarse:h-kit-touch-target', className)}>
      <NativeViewCover />
      <button type="button" onClick={onOpen}
        className={cn(KIT_FILL, KIT_FOCUS, 'flex h-full min-w-0 items-center gap-2 rounded-kit-chip pl-2 pr-2 text-left text-kit-ui text-kit-foreground [--kit-fill:transparent]')}>
        <span className="relative flex shrink-0">
          {recipient.head && <HeadSlot size={24}>{recipient.head}</HeadSlot>}
          {answer && <span role="status" aria-label={t('kitConversation.arrived')}
            className={cn('size-2.5 rounded-full bg-kit-primary', recipient.head && 'absolute -right-0.5 -top-0.5')} />}
        </span>
        <span className="grid min-w-0 leading-tight">
          <span className="truncate font-semibold">{answer ? t('kitConversation.hasAnswered', { name: recipient.name }) : recipient.name}</span>
          {answer !== true && <span className="truncate text-kit-micro text-kit-muted-foreground">{answer || t('kitConversation.askedWaiting')}</span>}
        </span>
      </button>
      <IconButton size="sm" aria-label={t('kitConversation.close')} onClick={onClose} icon={<X />} />
    </div>
  );
}
