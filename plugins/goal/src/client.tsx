/** Browser half of the goal: its pill by the composer, and its settings. */
import { createElement, lazy, Suspense } from 'react';
import { installPackageStyles, scopedToPackage, type ClientContext } from '@timon/system';
import { onAccountChange } from '@timon/ui';
import css from 'timon:styles';
import { connectGoals, forgetGoals, goalMoved, reloadGoals } from './goals.js';
import { GoalPill } from './pill.js';

const PLUGIN = 'goal';

// Read when the tab opens: the chat starts without it.
const Settings = lazy(() => import('./settings.js').then((m) => ({ default: m.GoalSettings })));

export function apply(ctx: ClientContext): void {
  ctx.effect(() => installPackageStyles(PLUGIN, css));
  ctx.effect(() => connectGoals((path, init) => ctx.api(path, init)));
  ctx.effect(() => ctx.realtime.subscribe('changed', goalMoved));
  ctx.effect(() => {
    // A change announced while the machine slept, or the stream was down, is not told again.
    const onVisible = (): void => { if (!document.hidden) reloadGoals(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  });
  ctx.effect(() => onAccountChange(() => {
    forgetGoals();
    reloadGoals();
  }));
  ctx.effect(() => ctx.slots.register({ slot: 'chat.composer.action' }, scopedToPackage(PLUGIN, GoalPill)));
  ctx.effect(() => ctx.slots.register(
    { slot: 'settings.section' },
    scopedToPackage(PLUGIN, () => <Suspense fallback={null}><Settings settings={ctx.settings} /></Suspense>),
  ));
}
