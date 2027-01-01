'use client';

import React, { createContext, type ReactElement } from 'react';
import { SlotRegion } from './render';
import { settingsSlotForGroup } from './settings-slots';

export type ResourceMemoryInfo = {
  detectedRamGb: number;
  autoClassGb: number;
  presets: { ramGb: number; missionGb: number; dayGb: number; nightGb: number }[];
};

export const NativeSettingsContext = createContext<{
  resourceMemory: ResourceMemoryInfo | null;
  refresh: () => Promise<boolean>;
  /** The field of a setting shows a number it refuses: the save bar waits. */
  onRefused?: (key: string, refused: boolean) => void;
  /** False when the preset hides the advanced settings zone. Native panes that
   *  host advanced settings honor it so they stay consistent with the rows. */
  includeAdvanced?: boolean;
  /** Grows when the window's save bar kept something: a pane that read the settings itself reads them again. */
  revision?: number;
  /** The key of the row a search led to, lit for a moment. */
  highlighted?: string | null;
} | null>(null);

/**
 * Graft slot of a native settings category, painted after the product's
 * own rows. Weightless while empty: no frame, no reserved gap, no heading.
 */
export function NativeCategoryGraft({ group }: { group: string }): ReactElement | null {
  return <SlotRegion name={settingsSlotForGroup(group)} className="flex min-w-0 flex-col gap-5" />;
}
