import React from 'react';
import alexIdleHd from '../assets/mascots/alex-idle-hd.webp';
import alexIdle from '../assets/mascots/alex-idle-mini.webp';
import alexWorking from '../assets/mascots/alex-working-mini.webp';
import alexWaiting from '../assets/mascots/alex-waiting-mini.webp';
import alexDone from '../assets/mascots/alex-done-mini.webp';
import alexBlocked from '../assets/mascots/alex-error-mini.webp';
import sableIdleHd from '../assets/mascots/sable-idle-hd.webp';
import sableIdle from '../assets/mascots/sable-idle-mini.webp';
import sableWorking from '../assets/mascots/sable-working-mini.webp';
import sableWaiting from '../assets/mascots/sable-waiting-mini.webp';
import sableDone from '../assets/mascots/sable-done-mini.webp';
import sableBlocked from '../assets/mascots/sable-error-mini.webp';
import cannelleIdleHd from '../assets/mascots/cannelle-idle-hd.webp';
import cannelleIdle from '../assets/mascots/cannelle-idle-mini.webp';
import cannelleWorking from '../assets/mascots/cannelle-working-mini.webp';
import cannelleWaiting from '../assets/mascots/cannelle-waiting-mini.webp';
import cannelleDone from '../assets/mascots/cannelle-done-mini.webp';
import cannelleBlocked from '../assets/mascots/cannelle-error-mini.webp';
import indigoIdleHd from '../assets/mascots/indigo-idle-hd.webp';
import indigoIdle from '../assets/mascots/indigo-idle-mini.webp';
import indigoWorking from '../assets/mascots/indigo-working-mini.webp';
import indigoWaiting from '../assets/mascots/indigo-waiting-mini.webp';
import indigoDone from '../assets/mascots/indigo-done-mini.webp';
import indigoBlocked from '../assets/mascots/indigo-error-mini.webp';
import mousseIdleHd from '../assets/mascots/mousse-idle-hd.webp';
import mousseIdle from '../assets/mascots/mousse-idle-mini.webp';
import mousseWorking from '../assets/mascots/mousse-working-mini.webp';
import mousseWaiting from '../assets/mascots/mousse-waiting-mini.webp';
import mousseDone from '../assets/mascots/mousse-done-mini.webp';
import mousseBlocked from '../assets/mascots/mousse-error-mini.webp';
import pruneIdleHd from '../assets/mascots/prune-idle-hd.webp';
import pruneIdle from '../assets/mascots/prune-idle-mini.webp';
import pruneWorking from '../assets/mascots/prune-working-mini.webp';
import pruneWaiting from '../assets/mascots/prune-waiting-mini.webp';
import pruneDone from '../assets/mascots/prune-done-mini.webp';
import pruneBlocked from '../assets/mascots/prune-error-mini.webp';

/** Rendered stills of the six TIMs. Their origin is in `assets/mascots/NOTICE.md`. */
const STILLS = {
  alex: { hd: alexIdleHd, idle: alexIdle, working: alexWorking, waiting: alexWaiting, done: alexDone, blocked: alexBlocked },
  sable: { hd: sableIdleHd, idle: sableIdle, working: sableWorking, waiting: sableWaiting, done: sableDone, blocked: sableBlocked },
  cannelle: { hd: cannelleIdleHd, idle: cannelleIdle, working: cannelleWorking, waiting: cannelleWaiting, done: cannelleDone, blocked: cannelleBlocked },
  indigo: { hd: indigoIdleHd, idle: indigoIdle, working: indigoWorking, waiting: indigoWaiting, done: indigoDone, blocked: indigoBlocked },
  mousse: { hd: mousseIdleHd, idle: mousseIdle, working: mousseWorking, waiting: mousseWaiting, done: mousseDone, blocked: mousseBlocked },
  prune: { hd: pruneIdleHd, idle: pruneIdle, working: pruneWorking, waiting: pruneWaiting, done: pruneDone, blocked: pruneBlocked },
};
export type TimName = keyof typeof STILLS;
export type TimState = 'working' | 'waiting' | 'done' | 'blocked' | 'idle';
export const TIMS = Object.keys(STILLS) as TimName[];

/** One TIM, decorative: whoever holds it writes its name and its state. */
export function Tim({ name, state = 'idle', size = 32 }: { name: TimName; state?: TimState; size?: number }) {
  // The large still only exists at rest: the others are drawn for a list or a tab.
  const src = size > 64 && state === 'idle' ? STILLS[name].hd : STILLS[name][state];
  return <img src={src} alt="" aria-hidden="true" draggable={false} width={size} height={size}
    style={{ display: 'block', width: size, height: size, maxWidth: '100%', maxHeight: '100%', flexShrink: 0, objectFit: 'contain' }} />;
}

/** The face of an agent: the library draws its head at any size, and the still fills it. */
export const timFace = (name: TimName, state: TimState = 'idle', large = false) => ({
  variant: 'mascot' as const,
  flat: <img src={large ? STILLS[name].hd : STILLS[name][state]} alt="" draggable={false}
    style={{ width: '100%', height: '100%', minHeight: 0, objectFit: 'contain' }} />,
});
