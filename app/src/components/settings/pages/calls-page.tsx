'use client';

/** Settings › Voice › Calls: who answers a call and how it looks. The engines and the accounts come from the call plugin. */
import type { ReactElement, ReactNode } from 'react';
import { CallSphereStyleSettings } from '@/components/call/sphere-style-settings';
import { otherKeys, TechnicalRows, useKeyRows } from '../settings-key-rows';

export function CallsPage({ grafts }: { grafts: ReactNode }): ReactElement {
  const { rows } = useKeyRows();
  return <>{grafts}<CallSphereStyleSettings /><TechnicalRows keys={otherKeys(rows, [])} /></>;
}
