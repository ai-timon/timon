import type { CSSProperties, ReactNode } from 'react';
import { wheelPoint, type WheelRing } from '@/lib/phone-agents';
import { cn } from '../cn';
import { MIDDLE, TIM_BAND, TIM_RING, WHEEL_CORNER, WHEEL_REACH, WHEEL_ROOM, wheelArc, wheelSide, type WheelHand } from './agent-wheel-geometry';
import { WHEEL_COLOR, wheelColor, type WheelProject } from './agent-wheel-types';

/** Past the outer edge, for the shadow (px). */
const SHADOW_ROOM = 42;
const BOX = WHEEL_REACH + SHADOW_ROOM + WHEEL_ROOM;
/**
 * Taller than wide: a phone with a home bar holds the button higher than
 * `WHEEL_ROOM`. Down to the highest a corner goes, the foot of the box is
 * always out of the window.
 */
const BOX_HEIGHT = WHEEL_REACH + SHADOW_ROOM + WHEEL_CORNER;
/** How far the light of the project spreads on the ring of the TIMs, and where it comes from (px). */
const LIGHT_RADIUS = 118;
const LIGHT_FROM = 200;

/** `turn`: where it starts from, as `spin-in` and `spin-out` read it. */
export const wheelFrom = (degrees: number) => ({ '--wheel-from': `${degrees}deg`, '--wheel-back': `${-degrees}deg` }) as CSSProperties;

/**
 * One ring of the wheel, a quarter of a circle. It sweeps in by turning behind
 * the edge of its box, so that nothing but a transform moves. Same start, same
 * time and same curve as what stands on it (`WHEEL_FADE_IN`): whatever frames a
 * busy computer skips, no icon is there before its ring.
 */
export function WheelBand({ id, ring, width, hand, from, children }: {
  id: string; ring: WheelRing; width: number; hand: WheelHand;
  /**
   * The end it sweeps in from: beside the button, or above it. `null`: it only
   * fades in, for a button out of its corner, where the edge of the box is no
   * longer out of the window and would cut the ring, or its shadow, straight.
   */
  from: 'beside' | 'above' | null;
  children?: ReactNode;
}) {
  const left = hand === 'left' ? -WHEEL_ROOM : WHEEL_ROOM - BOX;
  const top = WHEEL_CORNER - BOX_HEIGHT;
  const sweep = from === null ? 0 : (from === 'beside' ? -90 : 90) * wheelSide(hand);
  const edge = (side: 1 | -1) => (ring.radius + (side * width) / 2) / (ring.radius + width / 2);
  return <div aria-hidden="true" className={cn('pointer-events-none absolute', from === null ? '[&>svg]:overflow-visible' : 'overflow-hidden')} style={{ left, top, width: BOX, height: BOX_HEIGHT }}>
    <svg viewBox={`${left} ${top} ${BOX} ${BOX_HEIGHT}`} width={BOX} height={BOX_HEIGHT}
      className={cn('[filter:drop-shadow(0_8px_14px_var(--kit-scrim))] motion-safe:spin-in-[var(--wheel-from)]', WHEEL_FADE_IN)}
      style={{ ...wheelFrom(sweep), transformOrigin: `${-left}px ${-top}px` }}>
      <defs>
        <radialGradient id={id} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={ring.radius + width / 2}>
          <stop offset={edge(-1)} className="[stop-color:var(--kit-surface-3)]" />
          <stop offset="1" className="[stop-color:var(--kit-surface-4)]" />
        </radialGradient>
      </defs>
      <path d={wheelArc(ring.radius, 0, 90, hand)} fill="none" strokeLinecap="round" strokeWidth={width} stroke={`url(#${id})`} />
      {children}
    </svg>
  </div>;
}

/** What the finger drags on a ring, between the faces. */
export function WheelHit({ ring, width, hand }: { ring: WheelRing; width: number; hand: WheelHand }) {
  return <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 size-px overflow-visible">
    <path d={wheelArc(ring.radius, 0, 90, hand)} fill="none" stroke="transparent" strokeLinecap="round" strokeWidth={width} style={{ pointerEvents: 'stroke' }} />
  </svg>;
}

/** The colour of the chosen project on the ring of the TIMs, next to its pill (`data-wheel-follow`, moved by the ring of the projects). */
export function WheelLight({ id, projects, leaving, hand }: {
  id: string; projects: readonly WheelProject[]; leaving: string | undefined; hand: WheelHand;
}) {
  const at = wheelPoint(MIDDLE, LIGHT_FROM, hand);
  return <>
    <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x={-BOX} y={-BOX} width={2 * BOX} height={2 * BOX}>
      <path d={wheelArc(TIM_RING.radius, 0, 90, hand)} fill="none" stroke="white" strokeLinecap="round" strokeWidth={TIM_BAND} />
    </mask>
    <g mask={`url(#${id}-mask)`}>
      {projects.map((project, index) => {
        const light = `${id}-${index}`;
        const stop = (offset: string, opacity: number) => <stop offset={offset} stopOpacity={opacity} className="[stop-color:var(--wheel-color)]" />;
        return <g key={project.id} data-wheel-follow={project.id} className={cn(WHEEL_COLOR, WHEEL_GLIDE)} style={wheelColor(project)}>
          <radialGradient id={light} gradientUnits="userSpaceOnUse" cx={at.x} cy={at.y} r={LIGHT_RADIUS}>
            {stop('0', 0.32)}{stop('.45', 0.13)}{stop('1', 0)}
          </radialGradient>
          <circle cx={at.x} cy={at.y} r={LIGHT_RADIUS} fill={`url(#${light})`} className={project.id === leaving ? WHEEL_FADE_OUT : WHEEL_FADE_IN} />
        </g>;
      })}
    </g>
  </>;
}

/** What the finger does not move glides to its new place; under the finger it follows at once. */
export const WHEEL_GLIDE = 'motion-safe:transition-[transform,opacity] motion-safe:duration-kit-slow motion-safe:ease-kit-out [[data-turning]_&]:transition-none';
export const WHEEL_FADE_IN = 'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-slow motion-safe:ease-kit-out';
export const WHEEL_FADE_OUT = 'motion-safe:animate-out motion-safe:fade-out motion-safe:duration-kit-slow motion-safe:ease-kit-out motion-safe:fill-mode-forwards';
