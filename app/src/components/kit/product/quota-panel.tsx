'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_FOCUS_INSET } from '../states';
import { busiest, percent, QuotaMark, quotaTone, quotaValue, quotaWord, type ProviderQuota } from './quota-rings';

export interface QuotaPanelProps extends ComponentProps<'section'> {
  providers: readonly ProviderQuota[];
  /** The host Popover or Sheet owns placement and the portal. */
  variant?: 'popover' | 'wide-tile' | 'narrow-tile' | 'sheet';
  onClose?: () => void;
  returnFocus?: { current: HTMLElement | null };
}

export function QuotaPanel({ providers, variant = 'popover', onClose, returnFocus, onKeyDown, className, ...props }: QuotaPanelProps) {
  const floating = variant === 'popover' || variant === 'sheet';
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!floating) return;
    const previous = returnFocus?.current ?? document.activeElement;
    title.current?.focus();
    return () => { if (previous instanceof HTMLElement) previous.focus(); };
  }, [floating, returnFocus]);

  return <section {...props} role={floating ? 'dialog' : 'region'} aria-label={t('kitProduct.quotas')}
    className={cn('grid min-w-0 gap-4 p-kit-card-padding text-kit-ui text-kit-foreground',
      floating && 'max-h-[90dvh] overflow-y-auto rounded-kit-menu bg-kit-surface-3 shadow-kit-2',
      variant === 'sheet' && 'rounded-t-kit-sheet', className)}
    onKeyDown={event => {
      onKeyDown?.(event);
      if (floating && onClose && event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
        returnFocus?.current?.focus();
      }
    }}>
    <div className="flex items-center justify-between gap-2">
      <h2 tabIndex={floating ? -1 : undefined} ref={title} className={cn('text-kit-h2', KIT_FOCUS_INSET)}>{t('kitProduct.quotas')}</h2>
      {floating && onClose && <Button variant="ghost" onClick={onClose}>{t('kitProduct.close')}</Button>}
    </div>
    {!providers.length && <p>{t('kitProduct.unread')}</p>}
    {providers.map(provider => {
      const highest = busiest(provider);
      return <section key={provider.name} aria-label={provider.name} className="grid min-w-0 gap-2">
        <h3 className="flex flex-wrap items-center gap-2 font-semibold">
          <QuotaMark provider={provider} className={variant === 'wide-tile' ? 'size-[38px]' : 'size-8'} />
          <span className="min-w-0 flex-1 truncate">{provider.name}</span>
          <span className={cn('tabular-nums', quotaTone(highest))}>{quotaWord(highest)} {highest !== null && percent(highest)}</span>
        </h3>
        {(['fiveHours', 'sevenDays'] as const).map(key => {
          const reading = provider[key];
          const value = quotaValue(reading?.used);
          const label = t(`kitProduct.${key}`);
          const used = value === null ? t('kitProduct.unread') : percent(value);
          const reset = reading?.reset && t('kitProduct.reset', { time: reading.reset });
          return <div key={key} className="grid gap-1">
            <div className="flex flex-wrap justify-between gap-1 text-kit-small tabular-nums">
              <span>{label} · {used}</span><span className="text-kit-muted-foreground">{reset}</span>
            </div>
            {value !== null && <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}
              aria-valuetext={[used, label, reset].filter(Boolean).join(' · ')} className="h-1 overflow-hidden rounded-full bg-kit-foreground/10">
              <div style={{ width: value + '%' }} className={cn('h-full rounded-full bg-current motion-safe:transition-[width] motion-safe:duration-kit-slow', quotaTone(value))} />
            </div>}
          </div>;
        })}
        {!!provider.history?.length && <ol aria-label={t('kitProduct.trend')} className="flex h-8 items-end gap-1">
          {provider.history.slice(-7).map(point => {
            const value = quotaValue(point.used);
            const summary = [point.day, value === null ? t('kitProduct.unread') : percent(value)].join(' · ');
            return <li key={point.day} className="flex h-full flex-1 items-end" title={summary}>
              <span className="sr-only">{summary}</span>
              {value !== null && <span style={{ height: value + '%' }} className={cn('w-full rounded-kit-inline bg-current', quotaTone(value))} />}
            </li>;
          })}
        </ol>}
      </section>;
    })}
  </section>;
}
