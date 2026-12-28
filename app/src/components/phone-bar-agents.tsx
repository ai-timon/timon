'use client';

import React, { useContext, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FaceAgent } from '@/components/agent-face';
import { glyphOf, useAgentIdentities } from '@/components/agent-avatar';
import { IslandContentContext } from '@/components/islands/island-content';
import { useIslandRouteVisible } from '@/components/islands/island-workspace';
import { PhoneFace, PhonePill, PhoneRail } from '@/components/phone-pill';
import { useWidgetInFront } from '@/components/widget-host/widget-self';
import { useActiveAgents } from '@/lib/active-agents';
import { t } from '@/lib/i18n';
import type { Visage } from '@/lib/installed-agents';
import { usePhoneBarHost } from '@/lib/phone-bar';

/** One agent of a chat card. `label` is the nickname it has there, or its identifier. */
export type PhoneBarAgent = { name: string; label: string; visage: Visage };

/**
 * The agents of the chat card on screen, on the single bar of a phone: they
 * take the place of the pinned ones there, instead of a second row of agents
 * under the bar. Without that bar (a wide screen, Edit Layout) `children`, the
 * card's own row, are painted in place. A card another tab covers says nothing.
 *
 * Kept outside of what the card remounts for each agent, or the row would
 * start over at every tap.
 */
export function PhoneBarAgents({ agents, active, onSelect, onContextMenu, after, children }: {
  agents: readonly PhoneBarAgent[];
  active: string;
  onSelect: (agent: string) => void;
  onContextMenu?: (agent: string, event: MouseEvent) => void;
  /** The end of the row: the "+" that adds an agent. */
  after?: ReactNode;
  children?: ReactNode;
}): ReactNode {
  const host = usePhoneBarHost('agents');
  const routeVisible = useIslandRouteVisible();
  const inFront = useWidgetInFront();
  const onScreen = (useContext(IslandContentContext)?.active ?? true) && routeVisible && inFront;
  if (!host) return children;
  if (!onScreen) return null;
  return createPortal(
    <Row agents={agents} active={active} onSelect={onSelect} onContextMenu={onContextMenu} after={after} />,
    host,
  );
}

function Row({ agents, active, onSelect, onContextMenu, after }: Omit<Parameters<typeof PhoneBarAgents>[0], 'children'>) {
  const { identityOf } = useAgentIdentities();
  const states = new Map(useActiveAgents().map((agent) => [agent.name, agent.state]));
  return (
    <PhoneRail label={t('phoneBar.projects')}>
      {agents.map(({ name, label, visage }) => {
        const shown = label === name ? identityOf(name).label : label;
        // The face stands alone here: its initial is the name people read, not
        // the identifier, whose first letter a whole project may share.
        const face = visage.glyphe.toUpperCase() === glyphOf(name) ? { ...visage, glyphe: glyphOf(shown) } : visage;
        return (
          <PhonePill
            key={name}
            data-phone-favourite={name}
            name={shown}
            face={<PhoneFace color={visage.couleur} bare={!!visage.look}><FaceAgent visage={face} agent={name} /></PhoneFace>}
            state={states.get(name)}
            active={name === active}
            onSelect={() => onSelect(name)}
            onContextMenu={onContextMenu ? (event) => { event.preventDefault(); onContextMenu(name, event); } : undefined}
          />
        );
      })}
      {after}
    </PhoneRail>
  );
}
