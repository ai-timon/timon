'use client';

/**
 * The agents of a phone: the one on screen, with its name, on the single bar at
 * the top (`lib/phone-bar.ts`); the others at hand (`lib/phone-agents.ts`: the
 * pinned ones and those in a conversation with the person) behind its face in
 * the corner of the thumb. A tap there opens a wheel (`phone-wheel.tsx`) of them
 * all, the ones that wait first: four in sight, the thumb turns it to the next.
 * Every other agent is where it is on a computer: the Agents page, the "+" of a
 * chat card.
 *
 * With `card`, the agents of the chat card on screen that are not at hand come
 * after them, with its "+": the wheel is the only row of agents the card has on
 * a phone. All of the card's agents change its conversation, and keep the face,
 * the name and the menu they have there; the others lead to their chat.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useState, type ReactNode } from 'react';
import { Pin, PinOff, Users, X } from 'lucide-react';
import { AgentHead, glyphOf, showsMascot, useAgentIdentities } from '@/components/agent-avatar';
import { FaceAgent } from '@/components/agent-face';
import { useMenuPress } from '@/components/chat/chat-column-menu';
import { ChatLink } from '@/components/chat/chat-link';
import { FileContextMenu, type FileMenuItem } from '@/components/chat/file-context-menu';
import { PhoneFace, PhonePill, type PhoneFaceSize } from '@/components/phone-pill';
import { PhoneWheel } from '@/components/phone-wheel';
import { useStripClosed } from '@/hooks/use-strip-closed';
import { useStripRow } from '@/hooks/use-strip-row';
import { activeAgentsNow, useActiveAgents } from '@/lib/active-agents';
import { STATE_VISUALS, type ActiveAgent, type ActiveState } from '@/lib/agent-state';
import { chatHref } from '@/lib/chat-island-params';
import { t } from '@/lib/i18n';
import type { Visage } from '@/lib/installed-agents';
import { phoneAgents, wheelAgents, wheelName } from '@/lib/phone-agents';
import { setPhonePanel, usePhoneBar } from '@/lib/phone-bar';
import { usePhoneHand } from '@/lib/phone-hand';
import { closeTab, updateClosedTabs } from '@/lib/strip-closed';
import { parsePinnedTabs, setPinnedTab, withPinnedTabs } from '@/lib/strip-tabs';
import { cn } from '@/lib/utils';
import { writingField } from '@/lib/writing-field';

/** One agent of a chat card. `label` is the nickname it has there, or its identifier. */
export type PhoneBarAgent = { name: string; label: string; visage: Visage };

export type PhoneCardAgents = {
  agents: readonly PhoneBarAgent[];
  active: string;
  onSelect: (agent: string) => void;
  onContextMenu?: (agent: string, at: { clientX: number; clientY: number }) => void;
  /** After its last agent: the "+" that adds one. */
  after?: ReactNode;
};

/** Around the middle of its face, which the wheel puts in place. */
const SPOT = 'absolute -left-[22px] -top-[22px] grid size-11 select-none place-items-center rounded-full text-foreground no-underline outline-none transition-colors [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';
/**
 * Centred under its face wherever the wheel stands, as the face turns with it, and no wider than
 * `WHEEL_NAME_WIDTH`: wider, two names would touch.
 */
const SPOT_NAME = 'absolute left-1/2 top-full mt-0.5 line-clamp-2 w-max max-w-[68px] -translate-x-1/2 text-balance text-center text-[11px] font-medium leading-[13px] [overflow-wrap:anywhere]';

const PX: Record<PhoneFaceSize, number> = { sm: 24, md: 32, wheel: 36 };
/** Time for a phone to put its keyboard away and give the page its height back. */
const KEYBOARD_MS = 350;

/** `hidden`: gives the bar to another one, and stays mounted to be back at once. */
export function PhoneAgents({ card, hidden = false }: { card?: PhoneCardAgents; hidden?: boolean }): ReactNode {
  const { conversation, open, hosts, corner } = usePhoneBar();
  const hand = usePhoneHand();
  const { agents: configured, identityOf } = useAgentIdentities();
  const active = useActiveAgents();
  const closed = useStripClosed(active);
  const { raw: row, ready, update } = useStripRow();
  const [menu, setMenu] = useState<{ agent: ActiveAgent; x: number; y: number } | null>(null);
  /** Who was on the wheel when it opened (`wheelAgents`). */
  const [kept, setKept] = useState<readonly string[]>([]);
  if (hidden) return null;

  const pins = parsePinnedTabs(row);
  const current = card?.active ?? conversation?.agent ?? null;
  const onCard = new Map(card?.agents.map((agent) => [agent.name, agent] as const));
  const entries = phoneAgents({ configured, active, closed, pins, current, now: activeAgentsNow() });
  const others = entries.filter((entry) => entry.name !== current);
  const shown = entries.find((entry) => entry.name === current);
  const cardRest = (card?.agents ?? [])
    .filter(({ name }) => !entries.some((entry) => entry.name === name))
    .map(({ name }): ActiveAgent => active.find((agent) => agent.name === name)
      ?? { name, state: 'idle', mission_id: '', at: 0, pending_count: 0, project: null });

  const nameOf = (agent: string): string => {
    const own = onCard.get(agent);
    return own && own.label !== own.name ? own.label : identityOf(agent).label;
  };
  // Without an agent on screen, the line under the bar names what is.
  const name = !shown ? '' : card ? nameOf(shown.name) : conversation?.label ?? '';

  const faceOf = (entry: ActiveAgent, size: PhoneFaceSize, ring?: string, live = true): ReactNode => {
    const visage = onCard.get(entry.name)?.visage;
    if (visage) {
      // The face stands alone here: its initial is the name people read, not
      // the identifier, whose first letter a whole project may share.
      const face = visage.glyphe.toUpperCase() === glyphOf(entry.name) ? { ...visage, glyphe: glyphOf(nameOf(entry.name)) } : visage;
      return <PhoneFace color={visage.couleur} bare={!!visage.look} size={size} state={entry.state} ring={ring}><FaceAgent visage={face} agent={entry.name} live={live} size={PX[size]} /></PhoneFace>;
    }
    const identity = identityOf(entry.name);
    return <PhoneFace color={identity.accent} bare={showsMascot(identity)} size={size} state={entry.state} ring={ring}><AgentHead identity={identity} px={PX[size]} live={live} /></PhoneFace>;
  };

  const count = (agents: readonly ActiveAgent[], state: ActiveState) => agents.filter((entry) => entry.state === state).length;
  const summary = [
    count(others, 'needs_action') > 0 && t('phoneBar.agentsWaiting', { count: count(others, 'needs_action') }),
    count(others, 'thinking') > 0 && t('phoneBar.agentsWorking', { count: count(others, 'thinking') }),
  ].filter(Boolean).join(' · ');

  /**
   * The menu takes the focus, which puts the keyboard of a message being
   * written away, and the page's new height would close it: once that is done.
   */
  const openMenu = (agent: ActiveAgent, x: number, y: number): void => {
    const field = writingField();
    if (!field) { setMenu({ agent, x, y }); return; }
    field.blur();
    setTimeout(() => {
      const box = document.querySelector(`[data-phone-wheel] [data-phone-agent="${CSS.escape(agent.name)}"]`)?.getBoundingClientRect();
      setMenu({ agent, x: box ? box.left + box.width / 2 : x, y: box ? box.top + box.height / 2 : y });
    }, KEYBOARD_MS);
  };
  const spot = (entry: ActiveAgent) => {
    const own = card && onCard.has(entry.name) ? card : null;
    const cardMenu = own?.onContextMenu;
    return (
      <AgentSpot
        entry={entry}
        name={nameOf(entry.name)}
        // Still at rest: many moving faces would cost the page its frames.
        face={faceOf(entry, 'wheel', entry.name === current ? 'ring-muted' : 'ring-popover', entry.state !== 'idle')}
        current={entry.name === current}
        onPick={entry.name === current ? () => {} : own ? () => own.onSelect(entry.name) : undefined}
        onMenu={own
          ? cardMenu && ((x, y) => cardMenu(entry.name, { clientX: x, clientY: y }))
          : ready ? (x, y) => openMenu(entry, x, y) : undefined}
      />
    );
  };
  // The menu of the agent's tab on a wide bar, with the same rule: a pinned agent and the one on screen never hide.
  const menuItems = ({ agent }: { agent: ActiveAgent }): FileMenuItem[] => {
    const pinned = pins.includes(agent.name);
    const label = { name: nameOf(agent.name) };
    return [
      {
        key: 'pin',
        label: t(pinned ? 'strip.unpin' : 'strip.pin', label),
        icon: pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />,
        onSelect: () => { void update((raw) => withPinnedTabs(raw, setPinnedTab(parsePinnedTabs(raw), agent.name, !pinned))); },
      },
      ...(pinned || agent.name === current ? [] : [{
        key: 'dismiss',
        label: t('strip.dismiss', label),
        icon: <X className="size-3.5" />,
        onSelect: () => { updateClosedTabs((closedTabs) => closeTab(closedTabs, agent, activeAgentsNow())); },
        danger: true,
      }]),
    ];
  };

  const place = corner ?? hosts.corner;
  const group = [...entries, ...cardRest];
  const plate = corner ? 'ring-muted' : 'ring-popover';

  return (
    <>
      {shown && name && <PhonePill name={name} face={faceOf(shown, 'md')} state={shown.state} />}
      <span className="min-w-0 flex-1" />
      {/* Nobody at hand: a chat card still has its own agents, and its "+", to offer. */}
      {place && (entries.length > 0 || card) && (
        <PhoneWheel
          place={place}
          floating={!corner}
          hand={hand}
          // The agent on screen says its own state with its dot: the number is the others'.
          waiting={count(others, 'needs_action')}
          label={[t('phoneBar.atHand'), summary].filter(Boolean).join(' — ')}
          face={shown ? faceOf(shown, 'md', plate)
            : others.length === 0 ? <Users aria-hidden className="size-5 text-muted-foreground" />
              : (
                <span className="isolate flex">
                  {others.slice(0, 2).map((entry, index) => (
                    // The first one on top: the next would cover its dot.
                    <span key={entry.name} className={cn('relative rounded-full bg-popover', index > 0 && '-ml-1.5')} style={{ zIndex: 2 - index }}>
                      {faceOf(entry, 'sm', plate, false)}
                    </span>
                  ))}
                </span>
              )}
          items={wheelAgents(group, kept).map((entry) => ({ key: entry.name, node: spot(entry) }))}
          after={card?.after}
          onOpen={() => {
            setKept(group.map((entry) => entry.name));
            setPhonePanel('wheel');
          }}
        />
      )}
      {menu && open === 'wheel' && (
        <FileContextMenu
          x={menu.x}
          y={menu.y}
          label={t('workingAgents.tabMenu', { name: nameOf(menu.agent.name) })}
          items={menuItems(menu)}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}

/** One agent of the wheel: its face, and its name on two lines at most. */
function AgentSpot({ entry, name, face, current, onPick, onMenu }: {
  entry: ActiveAgent;
  name: string;
  face: ReactNode;
  current: boolean;
  /** Without it, a tap goes to the agent's chat. */
  onPick?: () => void;
  onMenu?: (x: number, y: number) => void;
}) {
  const menuPress = useMenuPress(onMenu);
  const failed = entry.state === 'done' && entry.failed === true;
  const visual = STATE_VISUALS[entry.state];
  const state = t(failed ? 'chatSurface.activeState.failed' : visual.labelKey);
  const content = (
    <>
      {face}
      <span data-wheel-name="" className={cn(SPOT_NAME, entry.state === 'needs_action' && visual.textClass)}>{wheelName(name)}</span>
    </>
  );
  const shared = {
    'data-phone-agent': entry.name,
    title: name,
    'aria-label': `${name} — ${state}`,
    'aria-current': current ? 'true' as const : undefined,
    className: cn(SPOT, current && 'bg-muted'),
    ...menuPress,
  };
  return onPick
    ? <button type="button" {...shared} onClick={() => { onPick(); setPhonePanel(null); }}>{content}</button>
    // A long press opens the menu, it never lifts the link.
    : <ChatLink href={chatHref(entry.name, entry.mission_id)} draggable={false} {...shared} onClick={() => setPhonePanel(null)}>{content}</ChatLink>;
}
