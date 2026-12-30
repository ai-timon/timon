'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { busiest, percent, QuotaMark, quotaTone, quotaValue, quotaWord, type ProviderQuota } from './quota-rings';

export interface QuotaPanelProps extends ComponentProps<'section'> {
  providers: readonly ProviderQuota[];
  /** The host Popover or Sheet owns placement and the portal. */
  variant?: 'popover' | 'wide-tile' | 'narrow-tile' | 'sheet';
  onRefresh?: () => void;
  onClose?: () => void;
  returnFocus?: { current: HTMLElement | null };
}

const DAYS = 7;
const CHART = { width: 300, height: 56 };

/** One line per provider over the last days, the busiest one in the accent. A missing day cuts the line. */
function Trend({ providers }: { providers: readonly ProviderQuota[] }) {
  const measured = providers.filter(provider => provider.history?.length);
  if (!measured.length) return null;
  const top = measured.reduce((a, b) => ((busiest(b) ?? -1) > (busiest(a) ?? -1) ? b : a));
  return <div className="grid gap-2 pt-3">
    <div className="flex justify-between gap-2 text-kit-micro text-kit-muted-foreground">
      <span>{t('kitProduct.trend')}</span>
      <span className="min-w-0 truncate text-kit-primary-text">{t('kitProduct.busiest', { name: top.name })}</span>
    </div>
    <svg aria-hidden="true" viewBox={`0 0 ${CHART.width} ${CHART.height}`} preserveAspectRatio="none" className="h-14 w-full fill-none">
      {[...measured.filter(provider => provider !== top), top].map(provider => {
        const points = provider.history!.slice(-DAYS);
        const runs: string[][] = [[]];
        points.forEach((point, index) => {
          const value = quotaValue(point.used);
          if (value === null) runs.push([]);
          else runs.at(-1)!.push(`${points.length > 1 ? 1 + index * (CHART.width - 2) / (points.length - 1) : CHART.width / 2},${CHART.height - 2 - value * (CHART.height - 4) / 100}`);
        });
        return runs.filter(run => run.length).map((run, index) => <polyline key={provider.name + index}
          points={(run.length > 1 ? run : [run[0], run[0]]).join(' ')} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
          className={provider === top ? 'stroke-kit-primary' : 'stroke-kit-muted-foreground/50'} />);
      })}
    </svg>
    {measured.map(provider => <ol key={provider.name} className="sr-only" aria-label={provider.name + ' · ' + t('kitProduct.trend')}>
      {provider.history!.slice(-DAYS).map(point => {
        const value = quotaValue(point.used);
        return <li key={point.day}>{[point.day, value === null ? t('kitProduct.unread') : percent(value)].join(' · ')}</li>;
      })}
    </ol>)}
  </div>;
}

/** Stacked where a tile is too narrow for both on a line: the name would shrink to one letter. */
function ProviderHead({ provider, stacked }: { provider: ProviderQuota; stacked?: boolean }) {
  const highest = busiest(provider);
  return <h3 className={cn('flex min-w-0 text-kit-small font-semibold', stacked ? 'flex-col' : 'items-baseline justify-between gap-2')}>
    <span className="min-w-0 truncate" title={provider.name}>{provider.name}</span>
    <span className="shrink-0 font-medium tabular-nums text-kit-muted-foreground"><span className="sr-only">{quotaWord(highest)} </span>
      {highest === null ? <span aria-hidden="true">—</span> : percent(highest)}</span>
  </h3>;
}

/** In a tile half the panel wide, the line shows the time alone; the meter says the whole sentence. */
function Meters({ provider }: { provider: ProviderQuota }) {
  return <div className="mt-auto grid gap-1.5">{(['fiveHours', 'sevenDays'] as const).map(key => {
    const reading = provider[key];
    if (!reading) return null;
    const value = quotaValue(reading.used);
    const label = t(`kitProduct.${key}`);
    const used = value === null ? t('kitProduct.unread') : percent(value);
    const reset = reading.reset && t('kitProduct.reset', { time: reading.reset });
    return <div key={key} className="grid gap-1">
      <div className="flex flex-wrap justify-between gap-x-1 text-kit-micro tabular-nums text-kit-muted-foreground">
        <span>{label}</span><span title={reset}>{value === null ? '—' : reading.reset}</span>
      </div>
      {value !== null && <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}
        aria-valuetext={[used, label, reset].filter(Boolean).join(' · ')} className="h-1 overflow-hidden rounded-full bg-kit-foreground/10">
        <div style={{ width: value + '%' }} className={cn('h-full rounded-full bg-current motion-safe:transition-[width] motion-safe:duration-kit-slow', quotaTone(value))} />
      </div>}
    </div>;
  })}</div>;
}

export function QuotaPanel({ providers, variant = 'popover', onRefresh, onClose, returnFocus, onKeyDown, className, ...props }: QuotaPanelProps) {
  const floating = variant === 'popover' || variant === 'sheet';
  const wide = variant === 'wide-tile';
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!floating) return;
    const previous = returnFocus?.current ?? document.activeElement;
    title.current?.focus();
    return () => { if (previous instanceof HTMLElement) previous.focus(); };
  }, [floating, returnFocus]);
  const measured = providers.filter(provider => busiest(provider) !== null);
  const unmeasured = providers.filter(provider => busiest(provider) === null);
  const narrow = variant === 'narrow-tile';
  const ring = wide ? 'size-[38px]' : narrow ? 'size-7' : 'size-8';

  return <section {...props} role={floating ? 'dialog' : 'region'} aria-label={t('kitProduct.quotas')}
    className={cn('relative grid min-w-0 text-kit-ui text-kit-foreground',
      variant === 'popover' && 'max-h-[90dvh] w-[336px] max-w-full overflow-y-auto rounded-kit-menu bg-kit-surface-3 px-4 pb-4 pt-3 shadow-kit-2',
      variant === 'sheet' && 'w-full pb-2',
      wide && 'rounded-kit-card bg-kit-surface-1 px-5 pb-5 pt-4',
      variant === 'narrow-tile' && 'rounded-kit-card bg-kit-surface-1 px-4 pb-4 pt-3', className)}
    onKeyDown={event => {
      onKeyDown?.(event);
      if (floating && onClose && event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
        returnFocus?.current?.focus();
      }
    }}>
    {/* A Sheet writes the title itself. */}
    <div className={cn('flex h-8 items-center justify-end gap-2', variant === 'sheet' && !onRefresh && !onClose && 'sr-only')}>
      <h2 tabIndex={floating ? -1 : undefined} ref={title} className={cn('text-kit-ui font-semibold', variant === 'sheet' ? 'sr-only' : !wide && 'flex-1', 'focus-visible:outline-none')}>{t('kitProduct.quotas')}</h2>
      {wide && <span className="min-w-0 flex-1 truncate text-kit-small text-kit-muted-foreground">{t('kitProduct.measured', { count: measured.length })}</span>}
      {onRefresh && <IconButton size="sm" className="text-kit-muted-foreground" aria-label={t('kitProduct.refresh')} icon={<RefreshCw />} onClick={onRefresh} />}
      {floating && onClose && <IconButton size="sm" className="text-kit-muted-foreground" aria-label={t('kitProduct.close')} icon={<X />} onClick={onClose} />}
    </div>
    {!providers.length && <p className="py-3 text-kit-small text-kit-muted-foreground">{t('kitProduct.unread')}</p>}
    {/* Measured providers side by side; one with nothing to draw takes a full line for its reason. */}
    {measured.length > 0 && <div data-quota-grid="measured" className="grid grid-cols-2 gap-2 pt-2">
      {measured.map(provider => <section key={provider.name} aria-label={provider.name} className="flex min-w-0 flex-col gap-2 rounded-kit-item bg-kit-foreground/[.05] p-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <QuotaMark provider={provider} className={ring} />
          <div className="min-w-0 flex-1"><ProviderHead provider={provider} stacked={narrow} /></div>
        </div>
        <Meters provider={provider} />
      </section>)}
    </div>}
    {unmeasured.length > 0 && <div data-quota-rows="unmeasured" className="grid gap-1.5 pt-2">
      {unmeasured.map(provider => <section key={provider.name} aria-label={provider.name} className="flex min-h-kit-touch-target min-w-0 items-start gap-2.5 rounded-kit-item bg-kit-foreground/[.03] px-2.5 py-2">
        <QuotaMark provider={provider} className="size-7" />
        <div className="min-w-0 flex-1">
          <ProviderHead provider={provider} />
          <p className="mt-1 text-kit-small text-kit-muted-foreground">{provider.note ?? t('kitProduct.unread')}</p>
        </div>
      </section>)}
    </div>}
    {variant !== 'narrow-tile' && <Trend providers={providers} />}
  </section>;
}
