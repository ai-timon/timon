import type { CSSProperties, ReactNode } from 'react';
import type { KitAgent } from './agent-head';

/** A place on the outer ring of the wheel: a project, or any other group of TIMs. */
export interface WheelProject {
  id: string;
  name: string;
  /**
   * Any CSS colour. Without one, the theme's accent. Only `#rgb` and `#rrggbb`
   * get a text colour worked out to be readable on them.
   */
  color?: string | null;
  /** Without one, the first letter of the name. */
  icon?: ReactNode;
  agents: readonly WheelAgent[];
}

/** `detail`: what the agent is doing or asking, in a few words, shown when it is aimed at. */
export type WheelAgent = KitAgent & { detail?: string };

/** What the finger, the mouse or the keyboard is on. `id`: the agent's name, or the project's. */
export type WheelAim = { kind: 'agent' | 'project'; id: string } | { kind: 'search' | 'new'; id?: undefined };

export const sameAim = (a: WheelAim | null, b: WheelAim | null): boolean => a?.kind === b?.kind && a?.id === b?.id;

/** Put on what can be aimed at, and read back from under the finger. */
export const aimProps = (aim: WheelAim) => ({ 'data-wheel-aim': aim.kind, 'data-wheel-id': aim.id });

export function aimAt(target: Element | null): WheelAim | null {
  const el = target?.closest('[data-wheel-aim]');
  const kind = el?.getAttribute('data-wheel-aim');
  const id = el?.getAttribute('data-wheel-id') ?? '';
  if (kind === 'agent' || kind === 'project') return { kind, id };
  return kind === 'search' || kind === 'new' ? { kind } : null;
}

/** `--wheel-color` for what is inside: the project's own, or the accent. */
export const WHEEL_COLOR = '[--wheel-color:var(--kit-primary)]';
export const wheelColor = (project: WheelProject) => ({ '--wheel-color': project.color || undefined }) as CSSProperties;
