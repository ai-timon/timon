'use client';

import { useEffect, type ComponentProps, type ReactNode } from 'react';
import { Users, X } from 'lucide-react';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';
import type { KitAgent } from './agent-head';

/** The round button that opens the wheel: two heads, and how many TIMs wait. */
export function WheelButton({ agents, open, waiting, head, shortcut, className, ...props }: ComponentProps<'button'> & {
  agents: readonly KitAgent[];
  open: boolean;
  waiting: number;
  head: (agent: KitAgent, size: number) => ReactNode;
  shortcut?: string;
}) {
  return <button type="button" aria-expanded={open} aria-keyshortcuts={shortcut ? 'Alt+' + shortcut : undefined} {...props}
    className={cn('relative flex size-kit-fab-size items-center justify-center rounded-full shadow-kit-2 [--kit-fill:var(--kit-surface-3)]', KIT_FILL, KIT_FOCUS, KIT_PRESS, className)}>
    {open ? <X aria-hidden="true" className="size-5" />
      : agents.length ? agents.slice(0, 2).map(agent => <span key={agent.name} className="inline-flex [&+span]:-ml-2">{head(agent, 24)}</span>)
        : <Users aria-hidden="true" className="size-5 text-kit-muted-foreground" />}
    {!open && !!waiting && <span className="absolute right-0.5 top-0.5 grid h-kit-badge-size min-w-kit-badge-size place-items-center rounded-kit-chip bg-kit-warning px-1 text-kit-micro font-[650] tabular-nums text-kit-primary-foreground">{waiting}</span>}
  </button>;
}

/** Alt and a letter press the button, unless the page took the key. */
export function useWheelShortcut(button: () => HTMLElement | null, shortcut: string | undefined, on: boolean) {
  useEffect(() => {
    if (!shortcut || !on) return;
    const invoke = (event: KeyboardEvent) => {
      if (!event.altKey || event.repeat || event.key.toLowerCase() !== shortcut.toLowerCase() || event.defaultPrevented) return;
      event.preventDefault();
      button()?.click();
    };
    document.addEventListener('keydown', invoke);
    return () => document.removeEventListener('keydown', invoke);
  });
}
