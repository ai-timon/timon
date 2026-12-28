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
  /** Why there is no reading, e.g. "Not connected", with the command that connects it. */
  note?: ReactNode;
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
        // One pixel between the two windows: 5 hours outside, 7 days inside.
        const circle = { cx: 17, cy: 17, r: index ? 11.5 : 15.5 };
        return <g key={index}>
          <circle {...circle} className="stroke-kit-foreground/[.14]" strokeDasharray={used === null ? '1.5 3' : undefined} />
          {!!used && <circle {...circle} pathLength={100} strokeLinecap="round" strokeDasharray="100 200" strokeDashoffset={100 - used}
            className={cn('stroke-current motion-safe:transition-[stroke-dashoffset] motion-safe:duration-kit-slow', quotaTone(used))} />}
        </g>;
      })}
    </svg>
    <span className="grid size-[36%] place-items-center text-kit-micro font-semibold [&_svg:not([fill])]:fill-current [&_svg]:size-full">{provider.mark}</span>
  </span>;
}

/**
 * Overlapped, the left ring sits on top and 2 px of air separate the two. The
 * right one is cut out rather than covered, so it works on any surface.
 */
const BITE = '[mask-image:radial-gradient(circle_19px_at_-8.5px_50%,transparent_18.5px,currentColor_19px)]';
const NARROW_BITE = 'max-lg:[mask-image:radial-gradient(circle_19px_at_-8.5px_50%,transparent_18.5px,currentColor_19px)]';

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
    className={cn('inline-flex h-9 min-w-0 items-center rounded-kit-control px-1.5 text-kit-foreground kit-coarse:min-h-kit-touch-target [--kit-fill:transparent]', KIT_FOCUS, KIT_FILL, KIT_PRESS, KIT_DISABLED, className)}>
    {providers.map((provider, i) => <QuotaMark provider={provider} key={provider.name}
      className={cn(i > 0 && (overlap ? cn('ml-kit-quota-ring-overlap', BITE) : 'max-lg:ml-kit-quota-ring-overlap lg:ml-kit-quota-ring-gap ' + NARROW_BITE))} />)}
    {!!values.length && <span className="ms-1.5 hidden text-kit-micro font-[650] tabular-nums text-kit-foreground-2 lg:inline">{percent(Math.max(...values))}</span>}
  </button>;
}
