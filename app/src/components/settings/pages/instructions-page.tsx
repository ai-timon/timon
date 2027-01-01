'use client';

/** Settings › Agents › Instructions: what every agent is told at each start, by the user, then by Timon. */
import { useState, type ReactElement } from 'react';
import { GlobalInstructionsSettings } from '@/plugins-client/settings/global-instructions-settings';
import { TimonPreamblePage, TimonPreambleRow, useTimonPreamble } from '@/plugins-client/settings/timon-preamble-settings';

export function InstructionsPage(): ReactElement {
  const preamble = useTimonPreamble();
  const [reading, setReading] = useState(false);
  if (reading) return <TimonPreamblePage preamble={preamble} onBack={() => setReading(false)} />;
  return <><GlobalInstructionsSettings /><TimonPreambleRow preamble={preamble} onOpen={() => setReading(true)} /></>;
}
