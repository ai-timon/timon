'use client';

/**
 * The git line of a project's state (`project.signal`), the client half of the
 * module that owns the route it reads: switched off, it takes its line with it.
 * The containers and the code index come with the `docker-supervision` and
 * `grepai` packages.
 */

import dynamic from 'next/dynamic';
import { PROJECT_SIGNAL_SLOT } from '@/lib/plugin-host/slots';
import type { BundledClientPlugin } from './types';

// Loaded on demand (docs/BUNDLE-SIZE.md): only a page that shows a project paints them.
const GitSignalLine = dynamic(() => import('./project-signals/git-line').then((m) => m.GitSignalLine), { ssr: false });

export const gitSignalClient: BundledClientPlugin = {
  module: '@timon/git',
  apply(ctx) {
    ctx.register({ slot: PROJECT_SIGNAL_SLOT, key: 'git', order: 10 }, GitSignalLine);
  },
};
