'use client';

import { useState, type ComponentProps, type ReactNode } from 'react';
import { nextStandardLimit } from '@/components/chat/chat-format';
import { formatContextWindow } from '@/lib/context-window';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS, KIT_PRESS } from '../states';

const DANGER = 40;
const ADVISE_COMPACTION = 80;
const STROKE = 2.5;
const FIGURE = 7.5;

export interface ContextRingProps extends Omit<ComponentProps<'button'>, 'children'> {
  used: number;
  limit: number | null;
  size?: 20 | 22;
  compacting?: boolean;
  generated?: number;
  model?: string;
  engine?: string;
  actions?: ReactNode;
  /** Wrap the detail in a popover or phone sheet. */
  renderPanel: (content: ReactNode, anchor: HTMLButtonElement, close: () => void) => ReactNode;
}

function short(value: number) {
  return formatContextWindow(value < 1000 ? value : Math.round(value / 1000) * 1000);
}

export function ContextRing({
  used, limit, size = 22, compacting, generated, model, engine, actions, renderPanel, onClick, className, ...props
}: ContextRingProps) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const maximum = limit && limit > 0 ? (used > limit ? nextStandardLimit(used) : limit) : null;
  const percent = maximum ? Math.max(0, used / maximum * 100) : null;
  const danger = percent !== null && percent >= DANGER;
  const center = maximum ? short(maximum) : '';
  const label = compacting ? t('kitConversation.compacting') : maximum && percent !== null
    ? t('kitConversation.used', { used: short(used), limit: center, percent: Math.round(percent) })
    : t('kitConversation.unknown', { used: short(used) });
  const circle = { cx: 11, cy: 11, r: (22 - STROKE) / 2, strokeWidth: STROKE, fill: 'none', pathLength: 100 };
  return <>
    <button {...props} type="button" aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={!!anchor}
      aria-busy={compacting || undefined} onClick={event => {
        onClick?.(event);
        if (!event.defaultPrevented) setAnchor(anchor ? null : event.currentTarget);
      }} className={cn(KIT_FOCUS, KIT_PRESS,
        'group relative inline-flex size-8 shrink-0 items-center justify-center rounded-full kit-hover:bg-kit-foreground/[.07] kit-press:bg-kit-control kit-coarse:size-kit-touch-target',
        danger ? 'text-kit-destructive' : 'text-kit-foreground/70', className)}>
      <span role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}
        aria-valuetext={label} className={cn('relative', size === 20 ? 'size-5' : 'size-kit-context-ring-size')}>
        <svg viewBox="0 0 22 22" className="size-full" aria-hidden="true">
          <circle {...circle} className="stroke-kit-muted-foreground/25" />
          {percent !== null && percent > 0 && <circle {...circle} transform="rotate(-90 11 11)" stroke="currentColor"
            strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100 - percent}
            className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-kit-slow" />}
          {/* The figure wears a halo of its button: where it nears the arc, the background passes between the two. */}
          {center && <text x="11" y={11 + FIGURE * .36} textAnchor="middle" fill="currentColor" fontSize={FIGURE} fontWeight="500" letterSpacing="-.02em"
            textLength={center.length >= 4 ? 13 : undefined} lengthAdjust={center.length >= 4 ? 'spacingAndGlyphs' : undefined}
            strokeWidth="2" strokeLinejoin="round" paintOrder="stroke"
            className="stroke-kit-surface-3 tabular-nums group-hover:stroke-[color-mix(in_srgb,var(--kit-surface-3),var(--kit-foreground)_7%)]">{center}</text>}
          {compacting && <circle {...circle} strokeLinecap="round" strokeDasharray="25 75"
            className="origin-center stroke-kit-primary motion-safe:animate-spin motion-reduce:animate-pulse" />}
        </svg>
      </span>
    </button>
    {anchor && renderPanel(
      <div className="space-y-2 text-kit-ui text-kit-foreground">
        <p className="flex justify-between gap-2 font-semibold">{t('kitConversation.window')}
          {percent !== null && <span className={cn('tabular-nums', danger && 'text-kit-destructive')}>{Math.round(percent)}%</span>}
        </p>
        {percent !== null && <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-kit-control">
          <div className={cn('h-full', danger ? 'bg-kit-destructive' : 'bg-kit-foreground/50')} style={{ width: percent + '%' }} />
        </div>}
        <div className="space-y-1 text-kit-small tabular-nums text-kit-muted-foreground">
          <p>{maximum ? t('kitConversation.tokens', { used, limit: maximum }) : label}</p>
          {generated !== undefined && <p>{t('kitConversation.generated', { count: generated })}</p>}
          {model && <p>{t('kitConversation.model')} · {model}</p>}
          {engine && <p>{t('kitConversation.engine')} · {engine}</p>}
          {percent !== null && percent >= ADVISE_COMPACTION && <p className="text-kit-destructive">{t('kitConversation.advice')}</p>}
        </div>
        {actions}
      </div>, anchor, () => { setAnchor(null); anchor.focus(); })}
  </>;
}
