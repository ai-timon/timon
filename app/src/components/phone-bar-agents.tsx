'use client';

import React, { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IslandContentContext } from '@/components/islands/island-content';
import { useIslandRouteVisible } from '@/components/islands/island-workspace';
import { PhoneAgents, type PhoneCardAgents } from '@/components/phone-agents';
import { useWidgetInFront } from '@/components/widget-host/widget-self';
import { usePhoneBarHost, usePhoneCard } from '@/lib/phone-bar';

export type { PhoneBarAgent } from '@/components/phone-agents';

/**
 * The agents of the chat card on screen, on the single bar of a phone: they
 * come before the others there, instead of a second row of agents under the
 * bar. Without that bar (a wide screen, Edit Layout) `children`, the card's own
 * row, are painted in place. A card another tab covers says nothing.
 *
 * Kept outside of what the card remounts for each agent, or the bar would
 * start over at every tap.
 */
export function PhoneBarAgents({ children, ...card }: PhoneCardAgents & { children?: ReactNode }): ReactNode {
  const host = usePhoneBarHost('agents');
  const routeVisible = useIslandRouteVisible();
  const inFront = useWidgetInFront();
  const onScreen = (useContext(IslandContentContext)?.active ?? true) && routeVisible && inFront;
  usePhoneCard(host !== null && onScreen);
  if (!host) return children;
  return createPortal(<PhoneAgents card={card} hidden={!onScreen} />, host);
}
