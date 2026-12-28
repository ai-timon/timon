'use client';

import { useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { getLocale, t } from '@/lib/i18n';
import { cn } from '../cn';
import { useDelayedLoading } from './skeleton';

const WARNING_AT = 70;
const DANGER_AT = 90;

export type ProgressProps = Omit<ComponentProps<'div'>, 'children'> & {
  label: string;
  detail?: ReactNode;
  /** A localized value with units, e.g. "164 k of 200 k tokens". */
  valueText?: string;
} & (
  | { variant?: 'determinate' | 'beam' | 'thresholds'; value: number; max?: number }
  | { variant: 'indeterminate'; value?: never; max?: never }
);

export function Progress({ label, variant = 'determinate', value, max = 100, detail, valueText, className, ...props }: ProgressProps): ReactElement {
  const id = useId();
  const unknown = variant === 'indeterminate';
  const visible = useDelayedLoading(unknown);
  const end = Number.isFinite(max) && max > 0 ? max : 100;
  const now = Math.max(0, Math.min(end, value || 0));
  const percent = now / end * 100;
  const threshold = variant !== 'thresholds' ? null : percent >= DANGER_AT ? 'danger' : percent >= WARNING_AT ? 'warning' : null;
  const beam = variant === 'beam';
  const figure = valueText ?? (now / end).toLocaleString(getLocale(), { style: 'percent' });
  return (
    <div {...props} className={cn('flex w-full flex-col gap-2 text-kit-ui text-kit-foreground', unknown && !visible && 'invisible', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span id={id}>{label}</span>
        <span className="text-end font-semibold tabular-nums">{unknown ? t('kitDisplay.working') : figure}</span>
      </div>
      <div role="progressbar" aria-labelledby={id} aria-valuemin={0} aria-valuemax={end}
        aria-valuenow={unknown ? undefined : now} aria-valuetext={unknown ? undefined : figure}
        className="h-kit-progress-height overflow-hidden rounded-kit-chip bg-kit-surface-sunken">
        {unknown ? (
          <div className="h-full w-[32%] rounded-kit-chip bg-kit-primary motion-safe:animate-progress-sweep motion-reduce:w-full motion-reduce:opacity-40" />
        ) : (
          <div style={{ width: `${percent}%` }} className={cn(
            'relative h-full overflow-hidden rounded-kit-chip motion-safe:transition-[width] motion-safe:duration-kit-slow motion-safe:ease-kit-out',
            beam ? 'bg-gradient-to-r from-kit-glow-warm/35 to-kit-primary-glow'
              : threshold === 'danger' ? 'bg-kit-destructive' : threshold ? 'bg-kit-warning' : 'bg-kit-primary',
          )}>
            {beam && now < end && (
              <>
                {/* The lit tip, and the glint that runs up to it: both stop with the work. */}
                <span className="absolute inset-y-0 end-0 w-3.5 bg-[radial-gradient(closest-side,var(--kit-beam-tip),transparent)]" />
                <span className="absolute inset-y-0 start-0 w-[30%] bg-[linear-gradient(90deg,transparent,var(--kit-beam-glint),transparent)] motion-safe:animate-progress-sweep motion-safe:[animation-duration:2.6s] motion-reduce:hidden" />
              </>
            )}
          </div>
        )}
      </div>
      {(variant === 'thresholds' || detail) && (
        <div className={cn('text-kit-small text-kit-muted-foreground', !threshold && !detail && 'sr-only')}>
          {/* The bar carries the colour, the word stays neutral. The region is there before the threshold, or the crossing is not announced. */}
          {variant === 'thresholds' && <span aria-live="polite" className="font-semibold text-kit-foreground-2">
            {threshold === 'danger' ? t('kitDisplay.almostFull') : threshold ? t('kitDisplay.soonFull') : null}
          </span>}
          {threshold && detail && ' · '}{detail}
        </div>
      )}
    </div>
  );
}
