'use client';

import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Search, X } from 'lucide-react';
import { within } from '@/components/use-wheel-turn';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { wheelPoint } from '@/lib/phone-agents';
import { writingField } from '@/lib/writing-field';
import { cn } from '../cn';
import { statusLabel } from '../display/status-dot';
import { KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';
import { WheelAgents, type WheelMenu } from './agent-wheel-agents';
import { WHEEL_FADE_IN, WheelBand, WheelLight } from './agent-wheel-band';
import {
  captionPlace, MIDDLE, SATELLITE_RADIUS, swapSide, TIM_BAND, TIM_RING, WHEEL_REACH, WHEEL_ROOM, wheelCentre, wheelHeight, type Point, type WheelHand,
} from './agent-wheel-geometry';
import { useLeaving } from './agent-wheel-leaving';
import { WheelProjects } from './agent-wheel-projects';
import { aimAt, aimProps, sameAim, WHEEL_COLOR, wheelColor, type WheelAgent, type WheelAim, type WheelProject } from './agent-wheel-types';

const TARGETS = '[tabindex="0"], button:not([tabindex="-1"])';
/** The TIMs of the last project leave in `--kit-duration-slow` (ms). */
const SWAP_MS = 240;
/** `--kit-touch-target` (px). */
const TARGET = 44;
const keepFocus = (event: MouseEvent) => { if (within(event)) event.preventDefault(); };
/** What the keyboard of a phone leaves of the window, which some browsers do not make shorter. */
const visibleHeight = () => {
  const visual = window.visualViewport;
  return visual ? Math.min(window.innerHeight, visual.offsetTop + visual.height) : window.innerHeight;
};

/** The wheel over the page, around the centre of its button. It lives as long as it is open, and the time it takes to leave. */
export function OpenWheel({ id, label, button, hand, projects, project, reduced, chosen, aim, byKey, closing, head, onAim, onActivate, onClose, onSearch, onNew, add, onMenu }: {
  id: string;
  label: string;
  /** The centre of the button. */
  button: Point;
  hand: WheelHand;
  /** None: no outer ring, only the TIMs of `project`. */
  projects: readonly WheelProject[];
  project: WheelProject;
  reduced: boolean;
  chosen?: string;
  aim: WheelAim | null;
  byKey: boolean;
  closing: boolean;
  head: (agent: WheelAgent, size: number) => ReactNode;
  onAim: (aim: WheelAim | null) => void;
  onActivate: (aim: WheelAim) => void;
  onClose: () => void;
  onSearch: boolean;
  onNew: boolean;
  /** The page's own "+". */
  add?: ReactNode;
  onMenu?: WheelMenu;
}) {
  const wheel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const view = { width: window.innerWidth, height: visibleHeight() };
  const centre = wheelCentre(button, view, hand);
  const inCorner = wheelHeight(button.y, view.height) === null;
  const index = projects.indexOf(project);
  const leaving = useLeaving(project.id, reduced ? 0 : SWAP_MS);
  const agents = project.agents;
  const aimed = aim?.kind === 'agent' ? aim.id : undefined;
  const at = agents.findIndex((agent) => agent.name === aimed);
  /** The way the last TIMs left, kept while the new ones stay. */
  const swap = useRef<{ id: string; index: number; side: 1 | -1 | 0 }>({ id: project.id, index, side: 0 });
  if (swap.current.id !== project.id) swap.current = { id: project.id, index, side: swapSide(swap.current.index, index) };

  // A message being written keeps the focus, and the keyboard of the phone with it.
  useEffect(() => {
    if (!closing && (byKey || !writingField())) list.current?.focus({ preventScroll: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- when it opens, or opens again while it folds.
  }, [closing]);

  const leave = useRef(onClose);
  leave.current = onClose;
  useEffect(() => {
    if (closing) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // A menu or a dialog opened from the wheel takes the key first.
      const dialog = document.activeElement?.closest('[role="dialog"]');
      if (document.querySelector('[role="menu"]') || (dialog && dialog !== wheel.current)) return;
      event.preventDefault();
      leave.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [closing]);

  const aimAgent = (to: number) => {
    const agent = agents[(to + agents.length) % agents.length];
    if (agent) onAim({ kind: 'agent', id: agent.name });
  };
  const step = (by: number) => {
    if (!projects.length) return;
    const to = (index + by + projects.length) % projects.length;
    const next = projects[to]!;
    if (next === project) return;
    const onTab = document.activeElement?.getAttribute('role') === 'tab';
    onActivate({ kind: 'project', id: next.id });
    onAim({ kind: 'project', id: next.id });
    if (onTab) wheel.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const { key } = event;
    if (!within(event)) return;
    if (onMenu && agents[at] && (key === 'ContextMenu' || (event.shiftKey && key === 'F10'))) {
      const box = document.getElementById(`${id}-${at}`)?.getBoundingClientRect();
      event.preventDefault();
      onMenu(agents[at], { x: box?.left ?? centre.x, y: box?.bottom ?? centre.y });
      return;
    }
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const onButton = event.target instanceof Element && event.target.closest('button') !== null;
    if (key === 'Tab') {
      const targets = Array.from(wheel.current?.querySelectorAll<HTMLElement>(TARGETS) ?? []);
      const from = targets.indexOf(document.activeElement as HTMLElement);
      const next = targets[(from + (event.shiftKey ? -1 : 1) + targets.length) % targets.length];
      next?.focus({ preventScroll: true });
      if (next === list.current && at < 0) aimAgent(0);
      else if (next !== list.current) onAim(aimAt(next ?? null));
    } else if (key === 'Enter' || key === ' ') {
      // A button answers by itself.
      if (onButton) return;
      if (aim) onActivate(aim);
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      list.current?.focus({ preventScroll: true });
      if (agents.length) aimAgent(at < 0 ? (key === 'ArrowDown' ? 0 : -1) : at + (key === 'ArrowDown' ? 1 : -1));
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') step((key === 'ArrowLeft') === (hand === 'right') ? 1 : -1);
    else if (key === '/' && onSearch) onActivate({ kind: 'search' });
    else if (key === '+' && onNew) onActivate({ kind: 'new' });
    else if (key.length === 1) {
      const found = agents.findIndex((agent) => agentLabel(agent).toLocaleLowerCase().startsWith(key.toLocaleLowerCase()));
      if (found >= 0) { list.current?.focus({ preventScroll: true }); aimAgent(found); }
    } else return;
    event.preventDefault();
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    // The page moving under a mouse at rest aims at nothing.
    if (event.pointerType !== 'mouse' || event.buttons || !within(event) || (!event.movementX && !event.movementY)) return;
    const next = aimAt(event.target as Element);
    if (!sameAim(next, aim)) onAim(next);
  };

  const count = (of: WheelProject) => t('kitProduct.wheelCount', { count: of.agents.length });
  const caption = ((): [string, string?] | null => {
    if (aim?.kind === 'search') return [t('kitProduct.wheelSearch')];
    if (aim?.kind === 'new') return [t('kitProduct.wheelNew'), project.name];
    if (aim?.kind === 'project') {
      const of = projects.find((one) => one.id === aim.id);
      return of ? [of.name, count(of)] : null;
    }
    const agent = agents[at];
    return agent ? [agentLabel(agent), agent.detail || statusLabel(agent.state)] : null;
  })();
  const captionAt = captionPlace(centre, view, hand);
  const handSide = hand === 'left' ? 'left' : 'right';

  const satelliteAt = (degrees: number, delay: number) => {
    const spot = wheelPoint(degrees, SATELLITE_RADIUS, hand);
    return { left: spot.x - TARGET / 2, top: spot.y - TARGET / 2, animationDelay: `${delay}ms` };
  };
  /** One alone stands in the middle. */
  const both = onSearch && (onNew || !!add);
  const satellite = (kind: 'search' | 'new', name: string, degrees: number, delay: number) => {
    const Icon = kind === 'new' ? Plus : Search;
    return <button key={kind} type="button" aria-label={name} title={name} {...aimProps({ kind })}
      className={cn('absolute grid size-kit-touch-target place-items-center rounded-full text-kit-foreground shadow-kit-2 [--kit-fill:var(--kit-surface-3)]', KIT_FILL, KIT_FOCUS, KIT_PRESS,
        aim?.kind === kind && '[--kit-fill:var(--kit-surface-4)]', WHEEL_FADE_IN, 'motion-safe:zoom-in-50 motion-safe:fill-mode-backwards')}
      style={satelliteAt(degrees, delay)}>
      <Icon aria-hidden="true" className="size-5" />
    </button>;
  };
  const middle = wheelPoint(MIDDLE, TIM_RING.radius, hand);
  const lists = leaving === undefined || !projects.length ? [project] : projects.filter((one) => one === project || one.id === leaving);

  return createPortal(
    // `overflow-clip`, not hidden: the focus going to what is out of sight must not scroll the wheel.
    <div data-kit-wheel="" inert={closing} className="fixed inset-0 z-50 touch-none select-none overflow-clip text-kit-foreground"
      onMouseDown={keepFocus} onContextMenu={keepFocus} onDragStart={keepFocus} onPointerMove={onPointerMove}
      onClick={(event) => { const hit = within(event) ? aimAt(event.target as Element) : null; if (hit) onActivate(hit); }}>
      <NativeViewCover />
      <div aria-hidden="true" onClick={onClose}
        className={cn('absolute inset-0 bg-kit-scrim motion-safe:duration-kit-base', closing ? 'motion-safe:animate-out motion-safe:fade-out motion-safe:fill-mode-forwards' : 'motion-safe:animate-in motion-safe:fade-in')} />
      {/* No size of its own: it is the centre, of both rings and of the way they fold. */}
      <div ref={wheel} id={id} role="dialog" aria-label={label} onKeyDown={onKeyDown}
        className={cn(WHEEL_COLOR, 'absolute size-0 motion-reduce:duration-kit-base motion-reduce:animate-in motion-reduce:fade-in',
          closing && 'motion-safe:duration-kit-fast motion-safe:animate-out motion-safe:fade-out motion-safe:zoom-out-90 motion-safe:fill-mode-forwards')}
        style={{ left: centre.x, top: centre.y, ...wheelColor(project) }}>
        {projects.length > 0 && <WheelProjects id={id} projects={projects} chosen={index} leaving={leaving} aim={aim} hand={hand} centre={centre} inCorner={inCorner} onStep={step} />}
        <WheelBand id={`${id}-agents`} ring={TIM_RING} width={TIM_BAND} hand={hand} from={inCorner ? 'beside' : null}>
          {projects.length > 0 && <WheelLight id={`${id}-light`} projects={lists} leaving={leaving} hand={hand} />}
        </WheelBand>
        <div ref={list} role="listbox" tabIndex={0} aria-label={project.name || label} aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} className="focus-visible:outline-none">
          {lists.map((one) => <WheelAgents key={one.id} id={one === project ? id : `${id}-left`} project={one} hand={hand} centre={centre}
            swap={swap.current.side} leaving={one !== project} chosen={chosen} aimed={one === project ? aimed : undefined} head={head} onMenu={onMenu} />)}
        </div>
        {!agents.length && <p className="pointer-events-none absolute w-24 -translate-x-1/2 -translate-y-1/2 text-balance text-center text-kit-small text-kit-foreground-2"
          style={{ left: middle.x, top: middle.y }}>{t('kitProduct.wheelEmpty')}</p>}
        {onSearch && satellite('search', t('kitProduct.wheelSearch'), both ? 67.5 : MIDDLE, 180)}
        {add ? <div data-wheel-add="" style={satelliteAt(both ? 22.5 : MIDDLE, 220)}
          className={cn('absolute grid size-kit-touch-target place-items-center rounded-full bg-kit-surface-3 shadow-kit-2', WHEEL_FADE_IN, 'motion-safe:zoom-in-50 motion-safe:fill-mode-backwards')}>{add}</div>
          : onNew && satellite('new', t('kitProduct.wheelNew'), both ? 22.5 : MIDDLE, 220)}
        <button type="button" aria-label={t('kitOverlays.close')} title={t('kitOverlays.close')} onClick={onClose}
          className={cn('absolute -left-6 -top-6 grid size-kit-fab-size place-items-center rounded-full shadow-kit-2 [--kit-fill:var(--kit-surface-3)]', KIT_FILL, KIT_FOCUS, KIT_PRESS)}>
          <X aria-hidden="true" className="size-5" />
        </button>
        {caption && captionAt && <div aria-hidden="true"
          className={cn('pointer-events-none absolute grid w-max max-w-[min(280px,80vw)] rounded-kit-card bg-kit-surface-3 px-4 py-2 shadow-kit-2', hand === 'right' && 'text-right', WHEEL_FADE_IN)}
          style={captionAt === 'above' ? { [handSide]: 16 - WHEEL_ROOM, bottom: WHEEL_REACH + 12 } : { [handSide]: WHEEL_REACH + 12, bottom: WHEEL_REACH / 2 }}>
          <span className="truncate text-kit-title">{caption[0]}</span>
          {caption[1] && <span className="line-clamp-2 text-kit-small text-kit-foreground-2">{caption[1]}</span>}
        </div>}
        {/* The list keeps the focus when the project changes: this says which one it now shows. */}
        <span className="sr-only" aria-live="polite">{projects.length > 0 && swap.current.side !== 0 && `${project.name}, ${count(project)}`}</span>
      </div>
    </div>,
    document.body,
  );
}
