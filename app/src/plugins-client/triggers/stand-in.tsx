'use client';

import { isModuleExplicitlyOn, isModuleOn } from '@/lib/capabilities';
import { registerTriggersSurfaces } from '../triggers';
import { ROUTINES_MODULE, TRIGGERS_MODULE } from './model';
import type { BundledClientPlugin } from '../types';

/**
 * The routines are listed by the Triggers page, which `@timon/triggers`
 * registers. This half only stands in when that module is off — a Free licence
 * minted before it existed runs routines without it — so the routines keep a
 * page. Never while capabilities are unknown: both halves would claim the same
 * keys. Nor without the `routines` package: they then say nothing of it.
 */
export const routinesClient: BundledClientPlugin = {
  module: ROUTINES_MODULE,
  apply(ctx) {
    if (!isModuleExplicitlyOn(ctx.caps, ROUTINES_MODULE) || isModuleOn(ctx.caps, TRIGGERS_MODULE)) return;
    registerTriggersSurfaces(ctx, 'nav.routines');
  },
};
