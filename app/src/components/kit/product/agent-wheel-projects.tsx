'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useWheelTurn } from '@/components/use-wheel-turn';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';
import { WHEEL_FADE_IN, WHEEL_FADE_OUT, WHEEL_GLIDE, WheelBand, wheelFrom, WheelHit } from './agent-wheel-band';
import {
  fitName, inkOn, PILL_BAND, PROJECT_BAND, PROJECT_NAME_MAX, PROJECT_RING, projectPill, projectSpots, wheelRotation, wheelSide, type Point, type WheelHand,
} from './agent-wheel-geometry';
import { aimProps, WHEEL_COLOR, wheelColor, type WheelAim, type WheelProject } from './agent-wheel-types';
import { useWheelNotch } from './agent-wheel-notch';

type Fit = { name: string; text: string; width: number };
/** Without a browser to measure it (px a letter). */
const LETTER = 7;

/** The outer ring: one project chosen, its name on a pill of its colour, the others as icons. */
export function WheelProjects({ id, projects, chosen, leaving, aim, hand, centre, inCorner, onStep }: {
  id: string;
  projects: readonly WheelProject[];
  chosen: number;
  /** The project left a moment ago, whose pill folds. */
  leaving: string | undefined;
  aim: WheelAim | null;
  hand: WheelHand;
  centre: Point;
  /** The button is in its own corner: the ring may sweep in from behind the edge of the window. */
  inCorner: boolean;
  onStep: (by: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const ruler = useRef<SVGTextElement>(null);
  const [fits, setFits] = useState<Record<string, Fit>>({});
  const current = projects[chosen]!;
  const fit = fits[current.id];

  useLayoutEffect(() => {
    const measure = (text: string) => {
      const el = ruler.current;
      if (!el || typeof el.getComputedTextLength !== 'function') return Array.from(text).length * LETTER;
      el.textContent = text;
      return el.getComputedTextLength();
    };
    setFits((known) => (known[current.id]?.name === current.name ? known
      : { ...known, [current.id]: { name: current.name, ...fitName(current.name, PROJECT_NAME_MAX, measure) } }));
  }, [current.id, current.name]);

  const spotsAt = (turn: number) => projectSpots({ count: projects.length, chosen, nameWidth: fit?.width ?? 0, turn, hand });
  const { reveal, handlers } = useWheelTurn({
    list, centre, hand, keys: projects.map((project) => project.id), ring: PROJECT_RING, glide: true, spots: spotsAt,
    // The pill and the light are not in the list: they follow their project.
    onTurn: (turn, moving) => {
      const wheel = root.current?.closest('[data-kit-wheel]');
      wheel?.toggleAttribute('data-turning', moving);
      const spots = spotsAt(turn);
      wheel?.querySelectorAll<SVGGElement>('[data-wheel-follow]').forEach((el) => {
        const spot = spots[projects.findIndex((project) => project.id === el.dataset.wheelFollow)];
        if (!spot) return;
        el.style.transform = `rotate(${wheelRotation(spot.angle, hand)}deg)`;
        el.style.opacity = String(spot.opacity);
      });
    },
  });
  useLayoutEffect(() => { reveal(chosen); }, [chosen, reveal]);
  useWheelNotch(root, onStep);

  return <div ref={root} {...handlers}>
    <WheelBand id={`${id}-projects`} ring={PROJECT_RING} width={PROJECT_BAND} hand={hand} from={inCorner ? 'above' : null} />
    <WheelHit ring={PROJECT_RING} width={PROJECT_BAND} hand={hand} />
    <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 size-px overflow-visible text-kit-ui font-semibold">
      <text ref={ruler} className="invisible" />
      {projects.map((project, at) => {
        const known = fits[project.id];
        const out = project.id === leaving;
        if (!known || !(out || project === current)) return null;
        const pill = projectPill(known.width, hand);
        return <g key={project.id} data-wheel-follow={project.id} className={cn(WHEEL_COLOR, WHEEL_GLIDE)} style={wheelColor(project)}>
          {/* They fade as one: the halves overlap. */}
          <g className={out ? WHEEL_FADE_OUT : WHEEL_FADE_IN}>
            {/* Its two halves start one over the other, and part: the pill stretches. */}
            {pill.halves.map((half, index) => <path key={index} d={half} fill="none" strokeWidth={PILL_BAND} strokeLinecap="round"
              className={cn('stroke-[color:var(--wheel-color)] motion-safe:duration-kit-slow motion-safe:ease-kit-out',
                out ? 'motion-safe:animate-out motion-safe:spin-out-[var(--wheel-from)] motion-safe:fill-mode-forwards' : 'motion-safe:animate-in motion-safe:spin-in-[var(--wheel-from)]')}
              style={wheelFrom((index === 0 ? 1 : -1) * wheelSide(hand) * pill.spread)} />)}
            <path id={`${id}-name-${at}`} d={pill.line} fill="none" />
            <text className="fill-kit-primary-foreground" style={{ fill: inkOn(project.color) }}>
              <textPath href={`#${id}-name-${at}`}>{known.text}</textPath>
            </text>
          </g>
        </g>;
      })}
    </svg>
    <div ref={list} role="tablist" aria-label={t('kitProduct.wheelProjects')}>
      {projects.map((project, index) => {
        const selected = index === chosen;
        const ink = inkOn(project.color);
        const aimed = aim?.kind === 'project' && aim.id === project.id;
        return <button key={project.id} type="button" role="tab" aria-selected={selected} aria-label={project.name} title={project.name}
          tabIndex={selected ? 0 : -1} {...aimProps({ kind: 'project', id: project.id })}
          className={cn(WHEEL_COLOR, 'absolute -left-[22px] -top-[22px] size-kit-touch-target rounded-full', WHEEL_GLIDE, KIT_FOCUS)}
          style={wheelColor(project)}>
          <span aria-hidden="true" className={cn('absolute inset-0.5 rounded-full bg-[color:var(--wheel-color)] opacity-0 motion-safe:transition-opacity', aimed && !selected && 'opacity-20')} />
          <span className={cn('relative grid size-full place-items-center text-kit-title motion-safe:transition-colors [&_svg]:size-5',
            // A colour the theme did not choose may be too close to the ring: the text colour pulls it away.
            selected ? 'text-kit-primary-foreground' : ink ? 'text-[color:color-mix(in_srgb,var(--wheel-color)_45%,var(--kit-foreground))]' : 'text-[color:var(--wheel-color)]', WHEEL_FADE_IN, 'motion-safe:zoom-in-50')}
            style={{ color: selected ? ink : undefined }}>
            {project.icon ?? Array.from(project.name.trim())[0]?.toLocaleUpperCase()}
          </span>
        </button>;
      })}
    </div>
  </div>;
}
