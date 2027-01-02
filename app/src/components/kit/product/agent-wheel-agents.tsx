'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useMenuPress } from '@/components/chat/chat-column-menu';
import { useWheelTurn } from '@/components/use-wheel-turn';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { wheelName, wheelPlace, wheelPoint, wheelSight } from '@/lib/phone-agents';
import { cn } from '../cn';
import { agentName, type AgentState } from './agent-head';
import { WHEEL_FADE_IN, WHEEL_FADE_OUT, wheelFrom, WheelHit } from './agent-wheel-band';
import { MIDDLE, TIM_BAND, TIM_RING, wheelSide, type Point, type WheelHand } from './agent-wheel-geometry';
import { useWheelNotch } from './agent-wheel-notch';
import { aimProps, type WheelAgent, type WheelProject } from './agent-wheel-types';

/** How far the TIMs turn as they leave for those of another project (degrees). */
const SWAP = 34;
/** More TIMs than that, and their dots would not fit in the quarter. */
const DOTS_MAX = 16;
const DOTS_RADIUS = 113;
const DOTS_STEP = 4.5;

const SIGNS: Partial<Record<AgentState, [fill: string, path: string]>> = {
  waiting: ['bg-kit-state-waiting', 'M4 4.3a2 2 0 1 1 2.7 1.9c-.5.2-.7.5-.7 1M6 9.6v.01'],
  working: ['bg-kit-state-working', 'M2.8 6v.01M6 6v.01M9.200 6v.01'],
  done: ['bg-kit-state-done', 'M3 6.3l2.200 2.200L9.200 4'],
  blocked: ['bg-kit-state-blocked', 'M6 2.800v3.600M6 9.200v.01'],
};

/** The state as a shape on a disc, never a colour alone. The option's name says it in words. */
function StateSign({ agent }: { agent: WheelAgent }) {
  const sign = SIGNS[agent.state];
  if (!agent.dot && !sign) return null;
  return <span aria-hidden="true" data-state={agent.state} className="absolute -bottom-0.5 -right-1 rounded-full bg-kit-surface-3 p-0.5">
    {agent.dot ?? <span className={cn('grid size-3.5 place-items-center rounded-full text-kit-primary-foreground', sign![0])}>
      <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={sign![1]} /></svg>
    </span>}
  </span>;
}

export type WheelMenu = (agent: WheelAgent, at: Point) => void;

function WheelOption({ id, agent, chosen, aimed, head, delay, onMenu }: {
  id: string; agent: WheelAgent; chosen: boolean; aimed: boolean; delay: number;
  head: (agent: WheelAgent, size: number) => ReactNode;
  onMenu?: WheelMenu;
}) {
  const press = useMenuPress(onMenu && ((x, y) => onMenu(agent, { x, y })));
  const name = agentLabel(agent);
  return <div id={id} role="option" aria-selected={chosen} aria-label={agentName(agent)} aria-description={agent.detail} title={name}
    {...press} {...aimProps({ kind: 'agent', id: agent.name })} data-phone-agent={agent.name}
    className="absolute -left-9 -top-[30px] w-[72px] cursor-pointer [-webkit-touch-callout:none]">
    <span className={cn('grid min-h-[60px] justify-items-center gap-1', WHEEL_FADE_IN, 'motion-safe:zoom-in-75 motion-safe:fill-mode-backwards')}
      style={{ animationDelay: `${delay}ms` }}>
      <span className={cn('relative inline-flex size-10 items-center justify-center motion-safe:transition-transform motion-safe:duration-kit-base motion-safe:ease-kit-out', aimed && 'scale-110')}>
        <span aria-hidden="true" className={cn('absolute -inset-1 rounded-full bg-[color:var(--wheel-color)] opacity-0 motion-safe:transition-opacity', aimed ? 'opacity-30' : chosen && 'opacity-20')} />
        <span className="relative inline-flex">{head(agent, 40)}</span>
        <StateSign agent={agent} />
      </span>
      <span className={cn('line-clamp-2 max-w-[66px] text-balance text-center text-kit-small leading-[14px] text-kit-foreground-2 [overflow-wrap:anywhere]', (aimed || chosen) && 'font-[650] text-kit-foreground')}>
        {wheelName(name)}
      </span>
    </span>
  </div>;
}

/** The TIMs of one project on the inner ring. Another project has a list of its own, which comes in as this one leaves. */
export function WheelAgents({ id, project, hand, centre, swap, leaving, chosen, aimed, head, onMenu }: {
  id: string;
  project: WheelProject;
  hand: WheelHand;
  centre: Point;
  /** Which way the TIMs of the last project left; 0 when the wheel opens. */
  swap: 1 | -1 | 0;
  leaving: boolean;
  chosen?: string;
  aimed?: string;
  head: (agent: WheelAgent, size: number) => ReactNode;
  onMenu?: WheelMenu;
}) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const keys = project.agents.map((agent) => agent.name);
  const count = keys.length;
  const { reveal, turnBy, handlers } = useWheelTurn({
    list, centre, hand, keys, ring: TIM_RING,
    onTurn: (turn) => {
      Array.from(dots.current?.children ?? []).forEach((el, index) => {
        (el as HTMLElement).style.opacity = String(0.25 + 0.6 * wheelSight(wheelPlace(index, turn, count, TIM_RING.shown), TIM_RING.shown));
      });
    },
  });
  const show = (name: string | undefined) => {
    const index = name === undefined ? -1 : keys.indexOf(name);
    if (index >= 0) reveal(index);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- where it opens, once: the person turns it from there.
  useLayoutEffect(() => { show(aimed ?? chosen); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another one is aimed at.
  useEffect(() => { show(aimed); }, [aimed]);
  useWheelNotch(root, turnBy);

  const side = wheelSide(hand);
  const turning = (out: string, into: string) => (leaving ? cn(WHEEL_FADE_OUT, out) : cn(WHEEL_FADE_IN, into));
  return <div ref={root} {...handlers} role="presentation" inert={leaving} aria-hidden={leaving || undefined}
    className={leaving ? 'pointer-events-none' : undefined}>
    {!leaving && <WheelHit ring={TIM_RING} width={TIM_BAND} hand={hand} />}
    <div role="presentation" className={turning('motion-safe:spin-out-[var(--wheel-back)]', 'motion-safe:spin-in-[var(--wheel-from)]')}
      style={wheelFrom(-(swap || 1) * side * SWAP)}>
      <ul ref={list} role="presentation">
        {project.agents.map((agent, index) => <li key={agent.name} role="presentation" className="absolute left-0 top-0 size-0">
          {/* Turned back as much as the ring turns: the faces stay upright. */}
          <div role="presentation" className={cn('absolute size-0', turning('motion-safe:spin-out-[var(--wheel-from)]', 'motion-safe:spin-in-[var(--wheel-back)]'))}>
            <WheelOption id={`${id}-${index}`} agent={agent} chosen={agent.name === chosen} aimed={agent.name === aimed} head={head}
              delay={swap ? 0 : 110 + 38 * Math.min(index, TIM_RING.shown)} onMenu={onMenu} />
          </div>
        </li>)}
      </ul>
    </div>
    {count > TIM_RING.shown && count <= DOTS_MAX && <div ref={dots} aria-hidden="true">
      {keys.map((key, index) => {
        const at = wheelPoint(MIDDLE + ((count - 1) / 2 - index) * DOTS_STEP, DOTS_RADIUS, hand);
        return <span key={key} className="absolute -left-0.5 -top-0.5 size-1 rounded-full bg-kit-foreground" style={{ transform: `translate(${at.x}px, ${at.y}px)` }} />;
      })}
    </div>}
  </div>;
}
