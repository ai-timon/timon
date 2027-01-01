import type { ComponentProps, ReactElement } from 'react';
import { formatNumber, formatPercent } from '@/lib/intl';
import { cn } from '../cn';

const BOX = 32;
const STROKE = 3;
const FIGURE = 9.5;

export interface ProgressRingProps extends Omit<ComponentProps<'span'>, 'children'> {
  /** What moves forward, for a screen reader: the ring only shows a figure. */
  label: string;
  value: number;
  max?: number;
  /** A localized value with units, e.g. "3 of 5 steps". */
  valueText?: string;
}

/** How far something has come, where a bar does not fit: the head of a row, a card. */
export function ProgressRing({ label, value, max = 100, valueText, className, ...props }: ProgressRingProps): ReactElement {
  const end = Number.isFinite(max) && max > 0 ? max : 100;
  const now = Math.max(0, Math.min(end, value || 0));
  // 100 is a promise: nothing rounds up to it.
  const percent = now < end ? Math.min(99, Math.round(now / end * 100)) : 100;
  const circle = { cx: BOX / 2, cy: BOX / 2, r: (BOX - STROKE) / 2, strokeWidth: STROKE, fill: 'none', pathLength: 100 };
  return (
    <span {...props} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={end} aria-valuenow={now}
      aria-valuetext={valueText ?? formatPercent(percent / 100)} className={cn('inline-flex size-8 shrink-0 text-kit-foreground', className)}>
      <svg viewBox={`0 0 ${BOX} ${BOX}`} className="size-full" aria-hidden="true">
        <circle {...circle} className="stroke-kit-control" />
        {/* A round cap paints a dot even at zero. */}
        {now > 0 && <circle {...circle} transform={`rotate(-90 ${BOX / 2} ${BOX / 2})`} strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100 - now / end * 100}
          className="stroke-kit-primary motion-safe:transition-[stroke-dashoffset] motion-safe:duration-kit-slow motion-safe:ease-kit-out" />}
        <text x={BOX / 2} y={BOX / 2 + FIGURE * 0.36} textAnchor="middle" fill="currentColor" fontSize={FIGURE} fontWeight="600" className="tabular-nums">{formatNumber(percent)}</text>
      </svg>
    </span>
  );
}
