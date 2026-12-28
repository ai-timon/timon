import type { ComponentProps, ReactNode } from 'react';
import { getLocale, t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';

export interface QuotaWindow {
  used: number | null;
  reset?: string;
}
export interface ProviderQuota {
  name: string;
  mark: ReactNode;
  fiveHours?: QuotaWindow;
  sevenDays?: QuotaWindow;
  /** Oldest first. A gap in the readings stays a gap. */
  history?: readonly { day: string; used: number | null }[];
}

const WARNING = 70;
const DANGER = 90;

export function quotaValue(value?: number | null) {
  return value == null || !Number.isFinite(value) ? null : Math.max(0, Math.min(100, value));
}
export function busiest(provider: ProviderQuota) {
  const values = [quotaValue(provider.fiveHours?.used), quotaValue(provider.sevenDays?.used)].filter(v => v !== null);
  return values.length ? Math.max(...values) : null;
}
export function percent(value: number) {
  return (value / 100).toLocaleString(getLocale(), { style: 'percent', maximumFractionDigits: 1 });
}
export function quotaTone(value: number | null) {
  if (value !== null && value >= DANGER) return 'text-kit-destructive';
  if (value !== null && value >= WARNING) return 'text-kit-warning';
  return 'text-kit-foreground-2';
}
export function quotaWord(value: number | null) {
  if (value === null) return t('kitProduct.unread');
  if (value === 100) return t('kitProduct.exhausted');
  if (value >= DANGER) return t('kitProduct.almost');
  return value >= WARNING ? t('kitProduct.soon') : t('kitProduct.calm');
}

export function quotaDescription(provider: ProviderQuota) {
  const value = busiest(provider);
  const resets = [provider.fiveHours, provider.sevenDays].map(w =>
    quotaValue(w?.used) === 100 && w?.reset ? t('kitProduct.reset', { time: w.reset }) : null);
  return [provider.name, value !== null && percent(value), quotaWord(value), ...resets].filter(Boolean).join(' · ');
}

export function QuotaMark({ provider, className }: { provider: ProviderQuota; className?: string }) {
  return <span aria-hidden="true" title={quotaDescription(provider)} className={cn('relative inline-grid size-kit-quota-ring-size shrink-0 place-items-center rounded-full text-kit-foreground-2', className)}>
    <svg viewBox="0 0 34 34" className="absolute inset-0 size-full -rotate-90 fill-none [stroke-width:var(--kit-quota-ring-stroke)]">
      {[provider.fiveHours, provider.sevenDays].map((window, index) => {
        const used = quotaValue(window?.used);
        const circle = { cx: 17, cy: 17, r: index ? 10.5 : 15.5, pathLength: 100 };
        return <g key={index}>
          <circle {...circle} className="stroke-kit-foreground/10" strokeDasharray={used === null ? '3 3' : undefined} />
          {used !== null && <circle {...circle} strokeDasharray="100" strokeDashoffset={100 - used}
            className={cn('stroke-current motion-safe:transition-[stroke-dashoffset] motion-safe:duration-kit-slow', quotaTone(used))} />}
        </g>;
      })}
    </svg>
    <span className="grid size-[36%] place-items-center [&_svg]:size-full [&_svg]:fill-current">{provider.mark}</span>
  </span>;
}

export interface QuotaRingsProps extends ComponentProps<'button'> {
  providers: readonly ProviderQuota[];
  variant?: 'spaced' | 'overlapped';
}

export function QuotaRings({ providers, variant, className, onClick, ...props }: QuotaRingsProps) {
  if (!providers.length) return null;
  const values = providers.map(busiest).filter(v => v !== null);
  const overlap = providers.length > 3 || variant === 'overlapped';
  const label = [t('kitProduct.quotas'), ...providers.map(quotaDescription)].join(' · ');
  return <button type="button" aria-haspopup="dialog" title={label} {...props} aria-label={label}
    onClick={event => props['aria-disabled'] === true || props['aria-disabled'] === 'true' ? event.preventDefault() : onClick?.(event)}
    className={cn('inline-flex min-w-0 items-center rounded-kit-control p-1 text-kit-foreground kit-coarse:min-h-kit-touch-target [--kit-fill:transparent]', KIT_FOCUS, KIT_FILL, KIT_PRESS, KIT_DISABLED, className)}>
    {providers.map((provider, i) => <QuotaMark provider={provider} key={provider.name}
      className={cn('bg-kit-chrome', i > 0 && (overlap ? 'ml-kit-quota-ring-overlap' : 'ml-kit-quota-ring-overlap lg:ml-kit-quota-ring-gap'))} />)}
    {!!values.length && <span className="ml-2 hidden text-kit-ui tabular-nums lg:inline">{percent(Math.max(...values))}</span>}
  </button>;
}
