'use client';

import { useEffect, useState } from 'react';
import { useStoredLayout } from '@/hooks/use-stored-layout';
import { usePreviousScope } from '@/hooks/use-previous-scope';
import { rowHandover } from '@/lib/layout-handover';
import { useWorkspaceLayout } from '@/components/workspace-layout-provider';
import { sharedStripScope } from '@/lib/workspace-scope';

/** Pins and options of the agents at hand: a habit of the account, one row for every view. */
export function useStripRow() {
  const { owner, previousOwner } = useWorkspaceLayout();
  const [stripScope, setStripScope] = useState<{ owner: string; scope: string } | null>(null);
  useEffect(() => {
    if (!owner) { setStripScope(null); return; }
    let alive = true;
    void sharedStripScope(owner).then((scope) => { if (alive) setStripScope({ owner, scope }); });
    return () => { alive = false; };
  }, [owner]);
  const previousStrip = usePreviousScope(previousOwner, sharedStripScope);
  return useStoredLayout(
    stripScope?.owner === owner && previousStrip !== undefined ? stripScope.scope : null,
    rowHandover(previousStrip),
  );
}
