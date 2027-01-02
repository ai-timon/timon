'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePrefersReducedMotion } from '@/components/mascot/reduced-motion';
import { useWheelCentre } from '@/components/use-wheel-centre';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { headOf } from './agent-head';
import type { AgentWheelProps } from './agent-wheel';
import { useWheelShortcut, WheelButton } from './agent-wheel-button';
import { WHEEL_LIFTED } from './agent-wheel-carry';
import { useLeaving } from './agent-wheel-leaving';
import { OpenWheel } from './agent-wheel-open';
import { useWheelPress } from './agent-wheel-press';
import { sameAim, type WheelAim, type WheelProject } from './agent-wheel-types';

/** Resting this long on a project, with the finger still down, chooses it (ms). */
const DWELL_MS = 140;
/** The wheel folds in `--kit-duration-fast` (ms). */
const FOLD_MS = 120;

/** The wheel with its ring of projects around the one of the TIMs (`AgentWheel` with `projects`). */
export function WheelRings({ agents, projects = [], project: opensOn, onProject, variant = 'right-handed', chosen, shortcut, onChoose, onShowAll, onNew, add, onMenu,
  renderHead = headOf, anchor, open: controlled, onOpenChange, onMove, className, ...props }: AgentWheelProps) {
  const id = `wheel${useId().replace(/\W/g, '')}`;
  const reduced = usePrefersReducedMotion();
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const [fab, setFab] = useState<HTMLButtonElement | null>(null);
  const button = anchor === undefined ? fab : anchor;
  const closing = useLeaving(open, reduced ? 0 : FOLD_MS) === true && !open;
  const at = useWheelCentre(useMemo(() => ({ current: button }), [button]), open || closing);

  // Without a project, the TIMs still have their ring: this one is never drawn.
  const groups: readonly WheelProject[] = projects.length ? projects : [{ id: '', name: '', agents }];
  const [selected, setSelected] = useState('');
  const [aim, setAim] = useState<WheelAim | null>(null);
  const [byKey, setByKey] = useState(false);
  const [sliding, setSliding] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    setSliding(false);
    if (open) {
      const first = groups.find((group) => group.id === opensOn) ?? groups[0]!;
      const agent = first.agents.find((one) => one.name === chosen) ?? first.agents[0];
      setSelected(first.id);
      // A finger has not aimed at anyone yet.
      setAim(byKey && agent ? { kind: 'agent', id: agent.name } : null);
    }
  }
  const project = groups.find((group) => group.id === (onProject ? opensOn : selected)) ?? groups[0]!;
  const select = (next: string) => { setSelected(next); onProject?.(next); };

  const setOpen = (next: boolean) => { setOwn(next); onOpenChange?.(next); };
  const close = () => {
    // A field being written in kept the focus: it still has it.
    if (document.getElementById(id)?.contains(document.activeElement)) button?.focus({ preventScroll: true });
    setByKey(false);
    setOpen(false);
  };
  const take = (next: WheelAim | null) => setAim((now) => (sameAim(now, next) ? now : next));
  const activate = (on: WheelAim) => {
    if (on.kind === 'project') { select(on.id); setAim(null); return; }
    const agent = on.kind === 'agent' ? project.agents.find((one) => one.name === on.id) : undefined;
    if (on.kind === 'agent' && !agent) return;
    close();
    if (agent) onChoose(agent);
    else if (on.kind === 'search') onShowAll?.();
    else onNew?.(project.id);
  };

  useWheelPress(button, {
    toggle: (key) => {
      if (open) { close(); return; }
      setByKey(key);
      setOpen(true);
    },
    slide: (next) => {
      if (!open) { setByKey(false); setOpen(true); }
      else setSliding(true);
      take(next);
    },
    lift: (next) => {
      setSliding(false);
      if (next) activate(next);
      else setAim(null);
    },
    move: onMove,
  });
  const resting = sliding && aim?.kind === 'project' ? aim.id : null;
  useEffect(() => {
    if (resting === null) return;
    const timer = setTimeout(() => select(resting), DWELL_MS);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the time runs from the moment the finger rests, not from each render.
  }, [resting]);
  useWheelShortcut(() => button, shortcut, true);

  const waiting = agents.filter((agent) => agent.state === 'waiting').length;
  const label = t('kitProduct.wheel', { waiting });
  const hand = variant === 'left-handed' ? 'left' : 'right';
  if (typeof document === 'undefined') return null;

  return <>
    {anchor === undefined && createPortal(
      <div {...props} className={cn('fixed bottom-[max(var(--kit-fab-inset),env(safe-area-inset-bottom))] z-50 text-kit-foreground', hand === 'left' ? 'left-kit-fab-inset' : 'right-kit-fab-inset', className)}>
        <WheelButton ref={setFab} agents={agents} open={open} waiting={waiting} head={renderHead} shortcut={shortcut} aria-label={label}
          // The open wheel has its own way out, in the middle.
          className={cn('select-none [-webkit-touch-callout:none]', WHEEL_LIFTED, (open || closing) && 'opacity-0')}
          aria-haspopup="dialog" aria-controls={open ? id : undefined} />
      </div>, document.body)}
    {(open || closing) && at && <OpenWheel id={id} label={label} button={at} hand={hand} projects={projects} project={project}
      reduced={reduced} chosen={chosen} aim={aim} byKey={byKey} closing={closing} head={renderHead}
      onAim={take} onActivate={activate} onClose={close} onSearch={!!onShowAll} onNew={!!onNew} add={add} onMenu={onMenu} />}
  </>;
}
