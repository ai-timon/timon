/** Browser half of the mobile app: Settings → Devices & network → Mobile app. */
import { createElement, lazy, Suspense } from 'react';
import { installPackageStyles, scopedToPackage, type ClientContext } from '@timon/system';
import css from 'timon:styles';
import { PLUGIN } from './scope.js';

// Read when the tab opens: the app starts without it.
const Settings = lazy(() => import('./settings.js').then((m) => ({ default: m.MobileAppSettings })));

export function apply(ctx: ClientContext): void {
  ctx.effect(() => installPackageStyles(PLUGIN, css));
  ctx.effect(() => ctx.slots.register({ slot: 'settings.section' }, scopedToPackage(PLUGIN, () => <Suspense fallback={null}><Settings /></Suspense>)));
}
