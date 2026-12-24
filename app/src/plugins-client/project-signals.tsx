'use client';

/**
 * The product's line of a project's state (`project.signal`): the code index,
 * the client half of the module that owns the route it reads. The git and
 * containers lines come with the packages `git` and `docker-supervision`.
 *
 * grepai is a tool of its own, not part of Timon: its line waits for the
 * capabilities to say `@timon/grepai` runs, rather than show on a guess
 * while they load (the rule every client half follows by default).
 */

import dynamic from 'next/dynamic';
import { isModuleExplicitlyOn } from '@/lib/capabilities';
import { PROJECT_SIGNAL_SLOT } from '@/lib/plugin-host/slots';
import type { BundledClientPlugin } from './types';

// Loaded on demand (docs/BUNDLE-SIZE.md): only a page that shows a project paints them.
const GrepaiSignalLine = dynamic(() => import('./project-signals/grepai-line').then((m) => m.GrepaiSignalLine), { ssr: false });

export const GREPAI_MODULE = '@timon/grepai';

export const grepaiSignalClient: BundledClientPlugin = {
  module: GREPAI_MODULE,
  apply(ctx) {
    if (!isModuleExplicitlyOn(ctx.caps, GREPAI_MODULE)) return;
    ctx.register({ slot: PROJECT_SIGNAL_SLOT, key: 'index', order: 30 }, GrepaiSignalLine);
  },
};
