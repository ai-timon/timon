'use client';

import { useEffect } from 'react';
import type { ActiveAgent } from '@/lib/agent-state';
import { reopenedTabs, updateClosedTabs, useClosedTabs, withoutTabs, type ClosedTabs } from '@/lib/strip-closed';

/**
 * The agents at hand the person hid, for every place that lists them: persisted
 * and shared with every mount (cf. `lib/strip-closed.ts`), a reload must not
 * bring back what was put away.
 */
export function useStripClosed(active: readonly ActiveAgent[]): ClosedTabs {
  const closed = useClosedTabs();
  // A tab a newer mission brought back stays back: forget its close.
  const reopened = reopenedTabs(closed, active).join('\n');
  useEffect(() => {
    if (!reopened) return;
    updateClosedTabs((tabs) => withoutTabs(tabs, reopened.split('\n')));
  }, [reopened]);
  return closed;
}
