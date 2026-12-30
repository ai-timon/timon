'use client';

import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { useMobile } from '@/hooks/use-mobile';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_FOCUS, KIT_PRESS } from '../states';
import { statusLabel } from '../display/status-dot';
import { agentName, dotOf, headOf, type KitAgent } from './agent-head';
import { ScenePlaque } from './scene-plaque';

export interface HorizonSceneProps extends ComponentProps<'section'> {
  variant?: 'home' | 'cockpit' | 'create' | 'flat';
  flat?: boolean;
  /** The session owner requests dawn only on the first visit. */
  dawn?: boolean;
  greeting?: { hour: number; name: string };
  /** The title of a working screen, with a date beside it. Replaces the greeting. */
  heading?: { title: string; detail?: string };
  /** Anything else in the sky: replaces the heading and the greeting. */
  sky?: ReactNode;
  views?: ReactNode;
  agents?: readonly KitAgent[];
  onChoose?: (agent: KitAgent) => void;
  onShowAll?: () => void;
}

const PHONE = '(max-width: 639px)';

export function HorizonScene({ variant = 'home', flat, dawn, greeting, heading, sky, views, agents = [], onChoose, onShowAll,
  children, className, ...props }: HorizonSceneProps) {
  const phone = useMobile(PHONE);
  const contrast = useSceneContrast();
  const simple = flat || variant === 'flat' || contrast;
  const cockpit = variant === 'cockpit';
  const create = variant === 'create';
  const short = useMobile('(max-height: 699px)');
  const size = create ? 56 : phone || short ? 40 : 64;
  const limit = create ? 1 : phone ? 4 : 5;
  const waiting = agents.find(agent => agent.state === 'waiting');
  const [lit, setLit] = useState(!dawn);
  useEffect(() => { setLit(true); }, []);
  const all = !cockpit && !create && agents.length > limit && onShowAll;
  return <section {...props} className={cn('min-w-0 text-kit-foreground', className)}>
    <div className={cn('relative isolate overflow-hidden rounded-kit-island bg-kit-surface-0',
      create ? 'h-kit-scene-height-create' : cockpit ? 'h-kit-scene-height-cockpit max-sm:h-[180px] [@media(max-height:699px)]:h-[180px]' : 'h-kit-scene-height-home max-sm:h-[220px] [@media(max-height:699px)]:h-[220px]')}>
      {!simple && <div aria-hidden="true" className="absolute inset-0 -z-10 bg-kit-scene-base">
        <div className={cn('size-full bg-kit-scene-glows motion-safe:transition-opacity motion-safe:duration-kit-scene', !lit && 'motion-safe:opacity-0')} />
      </div>}
      <div className="absolute inset-x-5 top-3.5 z-10 flex items-start justify-between gap-3">
        {sky ?? (heading ? <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <h1 className="text-kit-h1-phone sm:text-kit-h1">{heading.title}</h1>
          {heading.detail && <span className="text-kit-small tabular-nums text-kit-muted-foreground max-sm:sr-only">{heading.detail}</span>}
        </div> : greeting && <h1 className="min-w-0 text-balance text-kit-h1-phone md:text-kit-h1 lg:text-kit-display">
          {/* A phone has room for one sentence: the one that asks for something. */}
          {(!phone || !waiting) && <span>{greeting.hour >= 5 && greeting.hour < 12
            ? t('kitProduct.morning', { name: greeting.name }) : greeting.hour >= 12 && greeting.hour < 18
              ? t('kitProduct.afternoon', { name: greeting.name }) : t('kitProduct.evening', { name: greeting.name })} </span>}
          {waiting && t('kitProduct.awaiting', { name: '\uFFFC' }).split('\uFFFC').map((part, i) =>
            <span key={i}>{i > 0 && <em className="italic text-kit-primary-text">{agentLabel(waiting)}</em>}{part}</span>)}
        </h1>)}
        {views && !phone && <div className="shrink-0">{views}</div>}
      </div>
      {!cockpit && <div className="absolute inset-x-2 top-[62%] flex justify-around" style={{ marginTop: 3 - size }}>
        {agents.slice(0, limit).map((agent, index) => {
          const content = <>
            <span className="relative inline-flex shrink-0">
              {headOf(agent, size)}
              {!simple && <span aria-hidden="true" style={{ top: size - 2, transform: 'translateY(55%) scaleY(-.55)' }}
                className="pointer-events-none absolute inset-x-0 -z-10 origin-top opacity-[.16] blur-[1.5px] [.light_&]:opacity-[.22] [[data-kit-theme=light]_&]:opacity-[.22]">
                {headOf(agent, size)}
              </span>}
            </span>
            <ScenePlaque dot={!create && dotOf(agent)} state={create ? undefined : statusLabel(agent.state)}>{agentLabel(agent)}</ScenePlaque>
          </>;
          const item = cn('relative isolate flex min-w-0 flex-col items-center gap-2 rounded-kit-item px-1', create ? 'max-w-full' : 'flex-1',
            dawn && 'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-backwards motion-safe:duration-kit-slow');
          const style = dawn ? { animationDelay: 300 + 60 * index + 'ms' } : undefined;
          return create || !onChoose
            ? <span key={agent.name} className={item} style={style}>{content}</span>
            : <button key={agent.name} type="button" aria-label={agentName(agent)} className={cn(item, KIT_FOCUS, KIT_PRESS, 'kit-hover:brightness-110')}
                style={style} onClick={() => onChoose(agent)}>{content}</button>;
        })}
      </div>}
      {cockpit && <div className="absolute inset-x-3 top-[62%] flex justify-center gap-1.5 sm:gap-2" style={{ marginTop: 14 }}>{children}</div>}
      {all && <Button variant="ghost" size="sm" className="absolute bottom-2 left-1/2 -translate-x-1/2"
        onClick={all}>{t('kitProduct.all')}</Button>}
    </div>
    {phone && views && <div className="mt-2">{views}</div>}
  </section>;
}

function useSceneContrast() {
  return useMobile('(prefers-contrast: more), (prefers-reduced-transparency: reduce)');
}
