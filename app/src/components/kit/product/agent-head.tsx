'use client';

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { AgentLook } from '@/components/mascot/agent-look';
import { AgentMascotHost } from '@/components/mascot/agent-mascot';
import { usePrefersReducedMotion } from '@/components/mascot/reduced-motion';
import { useOnScreen } from '@/components/mascot/use-on-screen';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { statusLabel, type Status } from '../display/status-dot';

export type AgentState = Status;
export type AgentFace = {
  variant?: 'initial' | 'image' | 'emoji' | 'mascot';
  src?: string;
  emoji?: string;
  /** The agent's own mascot, drawn by the product in 3D or in 2D as the user chose. */
  look?: Partial<AgentLook>;
  /** Attach the page's shared renderer with the agent's own look. Return its release function. */
  opale?: (canvas: HTMLCanvasElement, frame: MascotFrame) => () => void;
  threeD?: (canvas: HTMLCanvasElement, frame: MascotFrame) => () => void;
  /** A still: an image that fills the head, shown alone or until a renderer is ready. */
  flat?: ReactNode;
};
export interface MascotFrame {
  state: AgentState;
  detail: 'mini' | 'hd';
  still: boolean;
  ready(): void;
  failed(): void;
}

export interface KitAgent {
  name: string;
  display_name?: string | null;
  state: AgentState;
  face?: AgentFace;
  dot?: ReactNode;
}

const DOTS = {
  working: 'bg-kit-state-working', waiting: 'bg-kit-state-waiting', done: 'bg-kit-state-done',
  blocked: 'bg-kit-state-blocked', idle: 'bg-kit-state-idle',
};

/** The holder already names the state, including when there is no room for its word. */
export function dotOf(agent: KitAgent, className?: string) {
  return agent.dot ?? <span aria-hidden="true" data-state={agent.state}
    className={cn('size-1.5 shrink-0 rounded-full', DOTS[agent.state], className)} />;
}

export function agentName(agent: KitAgent) {
  return t('kitProduct.identity', { name: agentLabel(agent), state: statusLabel(agent.state) });
}

export interface AgentHeadProps extends ComponentProps<'span'>, AgentFace {
  /** The display name, already resolved by the caller. */
  name: string;
  size?: number;
  state?: AgentState;
  /** A reply the user has not read. Say it in the holder's name too. */
  unread?: boolean;
}

function Mascot({ size, state, look, opale, threeD, flat }: Required<Pick<AgentHeadProps, 'size' | 'state'>> & AgentFace) {
  const holder = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const visible = useOnScreen(holder, true);
  const still = usePrefersReducedMotion();
  const [awake, setAwake] = useState(true);
  const [ready, setReady] = useState(false);
  const [failedRenderer, setFailedRenderer] = useState<AgentFace['opale']>();
  const useOpale = opale && opale !== failedRenderer && typeof WebGL2RenderingContext !== 'undefined' && typeof DecompressionStream !== 'undefined';
  const draw = useOpale ? opale : threeD;
  const width = useOpale ? Math.round(size * 1.6) : size;
  const pixels = Math.min(512, width * 2);
  useEffect(() => {
    const update = () => setAwake(!document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    const target = canvas.current;
    if (!target || !draw || !visible || !awake || document.hidden) return;
    let active = true;
    setReady(false);
    const failed = () => {
      if (!active) return;
      setReady(false);
      active = false;
      if (useOpale) setFailedRenderer(() => opale);
    };
    try {
      const stop = draw(target, {
        state, detail: size >= 160 ? 'hd' : 'mini', still,
        ready: () => { if (active) setReady(true); }, failed,
      });
      return () => { active = false; stop(); };
    } catch {
      failed();
    }
  }, [draw, useOpale, size, state, visible, awake, still]);
  return <span ref={holder} aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
    {(!draw || !ready) && (look
      ? <AgentMascotHost look={look} size={size} live state={state === 'blocked' ? 'error' : state} shadow={false} />
      : flat)}
    {draw && <canvas key={useOpale ? 'opale' : '3d'} ref={canvas} width={pixels} height={pixels}
      className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
      style={{ width, height: width, opacity: ready ? 1 : 0 }} />}
  </span>;
}

export function AgentHead({ name, size = 24, state = 'idle', variant = 'initial', src, emoji, look, opale, threeD, flat, unread,
  className, style, 'aria-label': label, ...props }: AgentHeadProps) {
  const [broken, setBroken] = useState<string>();
  const image = variant === 'image' && src && src !== broken;
  const glyph = variant === 'emoji' && emoji;
  // The initial grows slower than its disc: 9 px in a head of 20, 15 px in a head of 50.
  const initial = <span className="grid size-full place-items-center rounded-full bg-kit-surface-4 font-[650] text-kit-foreground"
    style={{ fontSize: Math.round(5 + size / 5) }}>
    {(name.match(/[\p{L}\p{N}]/u)?.[0] ?? Array.from(name)[0])?.toUpperCase()}
  </span>;
  return <span {...props} aria-label={label} role={label ? 'img' : undefined} aria-hidden={label ? undefined : true}
    className={cn('relative inline-grid shrink-0 place-items-center leading-none', className)}
    style={{ width: size, height: size, fontSize: size * 0.72, ...style }}>
    {image ? <img alt="" src={src} onError={() => setBroken(src)} className="size-full rounded-full object-cover" />
      : glyph || (variant === 'mascot'
        ? <Mascot size={size} state={state} look={look} opale={opale} threeD={threeD} flat={flat ?? initial} /> : initial)}
    {unread && <span aria-hidden="true" className="absolute end-0 top-0 size-2.5 rounded-full bg-kit-primary" />}
  </span>;
}

export function headOf(agent: KitAgent, size: number) {
  return <AgentHead {...agent.face} size={size} state={agent.state} name={agentLabel(agent)} />;
}
