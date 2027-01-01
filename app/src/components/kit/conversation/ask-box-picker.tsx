'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { StatusDot, type Status } from '../display/status-dot';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';

export interface Recipient {
  id: string;
  name: string;
  head?: ReactNode;
  /** What the TIM is doing, written at the end of its row. */
  state?: Status;
  shortcut?: ReactNode;
}

const slot = 'flex shrink-0 items-center justify-center [&>*]:max-h-full [&>*]:max-w-full';

/** A head held to the size its place asks for, whatever size the host drew it at. */
export function HeadSlot({ size, className, children }: { size: 20 | 24 | 28 | 36; className?: string; children: ReactNode }) {
  return <span aria-hidden="true" className={cn(slot, size === 20 ? 'size-5' : size === 24 ? 'size-6' : size === 28 ? 'size-7' : 'size-9', className)}>{children}</span>;
}

/** The field is at the bottom, next to what opened the list: it does not move while the list shortens above it. */
export function RecipientPicker({ id, phone, takeFocus, recipient, recipients, onChoose }: {
  id: string; phone: boolean; takeFocus: boolean;recipient: Recipient; recipients: readonly Recipient[]; onChoose: (item: Recipient) => void;
}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(() => Math.max(0, recipients.findIndex(r => r.id === recipient.id)));
  const search = useRef<HTMLInputElement>(null);
  const matches = recipients.filter(r => r.name.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => { if (takeFocus) search.current?.focus(); }, [takeFocus]);
  useEffect(() => { if (takeFocus) document.getElementById(id + index)?.scrollIntoView?.({ block: 'nearest' }); }, [id, index, takeFocus]);
  return (
    <div className={cn(phone ? 'space-y-2' : 'absolute bottom-full left-0 mb-2 w-[260px] max-w-full space-y-1.5 rounded-kit-menu bg-kit-surface-3 p-1 shadow-kit-2 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast')}>
      {phone && <p className="px-1 pt-1 text-kit-ui font-semibold">{t('kitConversation.writeTo')}</p>}
      <ul role="listbox" aria-label={t('kitConversation.search')} id={id}
        // On a phone the list fills upwards: the best match is the one nearest the field, under the thumb.
        className={cn('flex max-h-[min(334px,45dvh)] gap-0.5 overflow-y-auto', phone ? 'flex-col-reverse' : 'flex-col')}>
        {matches.map((item, i) => <li role="option" key={item.id} id={id + i} aria-selected={item.id === recipient.id}
          onClick={() => onChoose(item)} className={cn(KIT_FILL, 'flex shrink-0 cursor-pointer items-center gap-2.5 rounded-kit-item px-2.5 text-kit-ui kit-coarse:min-h-kit-touch-target',
            phone ? 'h-kit-touch-target' : 'h-10', i === index ? 'text-kit-foreground [--kit-fill:var(--kit-surface-4)]' : 'text-kit-foreground-2 [--kit-fill:transparent]')}>
          {item.head && <HeadSlot size={phone ? 28 : 24}>{item.head}</HeadSlot>}
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          {item.state && <StatusDot size="micro" state={item.state} className="shrink-0 gap-1 [&>span:first-child]:size-1.5" />}
          {item.shortcut}
        </li>)}
      </ul>
      <div className={cn('flex items-center gap-2 rounded-kit-control bg-kit-surface-sunken px-4 focus-within:text-kit-foreground', phone ? 'h-kit-touch-target' : 'mx-1 mb-1 h-8 kit-coarse:h-kit-touch-target')}>
        <Search aria-hidden="true" className="size-kit-icon-size shrink-0 text-kit-muted-foreground" />
        <input ref={search} role="combobox" aria-expanded="true" aria-controls={id} aria-activedescendant={matches[index] && id + index}
          aria-label={t('kitConversation.search')} placeholder={t('kitConversation.search')} value={query}
          className="min-w-0 flex-1 bg-transparent text-kit-ui font-normal caret-kit-primary placeholder:text-kit-faint-foreground focus-visible:outline-none kit-coarse:text-base"
          onChange={event => { setQuery(event.target.value); setIndex(0); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter' && matches[index]) {
              event.preventDefault();
              onChoose(matches[index]);
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setIndex(Math.max(0, Math.min(matches.length - 1, index + ((event.key === 'ArrowDown') !== phone ? 1 : -1))));
            }
          }} />
        <span role="status" className={cn('shrink-0 text-kit-small tabular-nums text-kit-muted-foreground', !phone && !query && 'sr-only')}>
          {t('kitConversation.matches', { count: matches.length, total: recipients.length })}
        </span>
      </div>
    </div>
  );
}

/** Five TIMs or fewer: their heads in a line, the chosen one larger, on a disc rather than in a ring. */
export function RecipientHeads({ recipient, recipients, disabled, onChoose }: {
  recipient: Recipient; recipients: readonly Recipient[]; disabled?: boolean; onChoose: (item: Recipient) => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  return (
    <div ref={group} role="radiogroup" aria-label={t('kitConversation.search')} className="flex min-w-0 items-center gap-1"
      onKeyDown={event => {
        const at = recipients.findIndex(r => r.id === recipient.id);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? recipients.length - 1
          : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (at + 1) % recipients.length
          : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (at - 1 + recipients.length) % recipients.length : -1;
        if (next < 0 || disabled) return;
        event.preventDefault();
        onChoose(recipients[next]!);
        group.current?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
      }}>
      {recipients.map(item => {
        const chosen = item.id === recipient.id;
        return (
          <button key={item.id} type="button" role="radio" aria-checked={chosen} aria-label={item.name} title={item.name} disabled={disabled}
            tabIndex={chosen ? 0 : -1} onClick={() => onChoose(item)}
            className={cn(KIT_FILL, KIT_FOCUS, 'grid shrink-0 place-items-center rounded-full p-0.5 text-kit-small font-semibold',
              chosen ? 'size-9 [--kit-fill:var(--kit-surface-4)]' : 'size-7 [--kit-fill:transparent] kit-coarse:size-9')}>
            {item.head ? <span aria-hidden="true" className={cn(slot, 'size-full')}>{item.head}</span> : Array.from(item.name)[0]}
          </button>
        );
      })}
    </div>
  );
}
