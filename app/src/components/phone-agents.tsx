'use client';

/**
 * The agents of a phone: the one on screen, with its name, on the single bar at
 * the top (`lib/phone-bar.ts`); the others at hand (`lib/phone-agents.ts`: the
 * pinned ones and those in a conversation with the person) behind its face in
 * the corner of the thumb. A tap there opens a wheel (`phone-wheel.tsx`) of them
 * all, the ones that wait first: four in sight, the thumb turns it to the next.
 * Around them, a ring of the projects (`wheelGroups`) leads to every other agent.
 *
 * With `card`, the agents of the chat card on screen that are not at hand come
 * after them, with its "+": the wheel is the only row of agents the card has on
 * a phone. All of the card's agents change its conversation, and keep the face,
 * the name and the menu they have there; the others lead to their chat.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { startTransition, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Pin, PinOff, Star, Users, X } from 'lucide-react';
import { AgentHead, glyphOf, showsMascot, useAgentIdentities } from '@/components/agent-avatar';
import { FaceAgent } from '@/components/agent-face';
import { FileContextMenu, type FileMenuItem } from '@/components/chat/file-context-menu';
import type { AgentState } from '@/components/kit/product/agent-head';
import type { WheelAgent, WheelProject } from '@/components/kit/product/agent-wheel';
import { PhoneFace, PhonePill, type PhoneFaceSize } from '@/components/phone-pill';
import { PhoneWheel } from '@/components/phone-wheel';
import { ProjectLogo } from '@/components/project-badge';
import { useProjectMeta } from '@/hooks/use-project-meta';
import { useStripClosed } from '@/hooks/use-strip-closed';
import { useStripRow } from '@/hooks/use-strip-row';
import { activeAgentsNow, useActiveAgents } from '@/lib/active-agents';
import type { ActiveAgent, ActiveState } from '@/lib/agent-state';
import { chatHref } from '@/lib/chat-island-params';
import { openChat } from '@/lib/chat-navigation';
import { t } from '@/lib/i18n';
import type { Visage } from '@/lib/installed-agents';
import { keptGroups, phoneAgents, WHEEL_AT_HAND, WHEEL_NO_PROJECT, WHEEL_WAITING, wheelGroups, type WheelGroup } from '@/lib/phone-agents';
import { usePhoneBar } from '@/lib/phone-bar';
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

/** An agent's state in the words of the library. */
const STATES: Record<ActiveState, AgentState> = { needs_action: 'waiting', thinking: 'working', done: 'done', idle: 'idle' };

const PX: Record<PhoneFaceSize, number> = { sm: 24, md: 32, wheel: 40 };
/** Time for a phone to put its keyboard away and give the page its height back. */
const KEYBOARD_MS = 350;

/** `hidden`: gives the bar to another one, and stays mounted to be back at once. */
export function PhoneAgents({ card, hidden = false }: { card?: PhoneCardAgents; hidden?: boolean }): ReactNode {
  const { conversation, open, hosts, corner } = usePhoneBar();
  const hand = usePhoneHand();
  const router = useRouter();
  const { agents: configured, identityOf } = useAgentIdentities();
  const projects = useProjectMeta();
  const active = useActiveAgents();
  const closed = useStripClosed(active);
  const { raw: row, ready, update } = useStripRow();
  const [menu, setMenu] = useState<{ agent: ActiveAgent; x: number; y: number } | null>(null);
  /** What the wheel held when it opened (`keptGroups`); `null` while it is closed. */
  const [kept, setKept] = useState<readonly WheelGroup[] | null>(null);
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

  const faceOf = (entry: Pick<ActiveAgent, 'name' | 'state'>, size: PhoneFaceSize, ring?: string, live = true): ReactNode => {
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
      const box = document.querySelector(`[data-kit-wheel] [data-phone-agent="${CSS.escape(agent.name)}"]`)?.getBoundingClientRect();
      setMenu({ agent, x: box ? box.left + box.width / 2 : x, y: box ? box.top + box.height / 2 : y });
    }, KEYBOARD_MS);
  };
  // The menu of the agent's tab on a wide bar, with the same rule: a pinned agent and the one on screen never hide, nor one that is not at hand.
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
      ...(pinned || agent.name === current || !entries.some((entry) => entry.name === agent.name) ? [] : [{
        key: 'dismiss',
        label: t('strip.dismiss', label),
        icon: <X className="size-3.5" />,
        onSelect: () => { updateClosedTabs((closedTabs) => closeTab(closedTabs, agent, activeAgentsNow())); },
        danger: true,
      }]),
    ];
  };

  const place = corner ?? hosts.corner;
  const plate = corner ? 'ring-muted' : 'ring-popover';

  const now = wheelGroups({ atHand: [...entries, ...cardRest], configured, active, projects, labelOf: nameOf });
  const isOpen = open === 'wheel';
  if (isOpen !== (kept !== null)) setKept(isOpen ? now : null);
  const groups = isOpen && kept ? keptGroups(now, kept) : now;
  const entryOf = (agent: string) => groups.flatMap((group) => group.agents).find((entry) => entry.name === agent);

  const wheelAgent = (entry: ActiveAgent): WheelAgent => ({
    name: entry.name,
    display_name: nameOf(entry.name),
    state: entry.state === 'done' && entry.failed ? 'blocked' : STATES[entry.state],
  });
  const ringOf = ({ id, agents }: WheelGroup): WheelProject => {
    const on = { id, agents: agents.map(wheelAgent) };
    if (id === WHEEL_WAITING) return { ...on, name: t('phoneBar.groupWaiting'), color: 'var(--kit-warning)', icon: <Bell /> };
    if (id === WHEEL_AT_HAND) return { ...on, name: t('phoneBar.groupAtHand'), icon: <Star /> };
    if (id === WHEEL_NO_PROJECT) return { ...on, name: t('phoneBar.groupNoProject'), icon: <Users /> };
    const project = projects.get(id);
    return { ...on, name: project?.name || id, color: project?.color, icon: project?.icon ? <ProjectLogo icon={project.icon} size="lg" /> : undefined };
  };
  const onChoose = ({ name: agent }: { name: string }): void => {
    if (agent === current) return;
    if (card && onCard.has(agent)) { card.onSelect(agent); return; }
    // The conversation on screen stays painted until the next one is ready.
    startTransition(() => openChat(chatHref(agent, entryOf(agent)?.mission_id), router));
  };
  const onMenu = ({ name: agent }: { name: string }, at: { x: number; y: number }): void => {
    const entry = entryOf(agent);
    if (card && onCard.has(agent)) card.onContextMenu?.(agent, { clientX: at.x, clientY: at.y });
    else if (entry && ready) openMenu(entry, at.x, at.y);
  };

  return (
    <>
      {shown && name && <PhonePill name={name} face={faceOf(shown, 'md')} state={shown.state} />}
      <span className="min-w-0 flex-1" />
      {/* Nobody at hand: the projects still have their agents, and a chat card its "+", to offer. */}
      {place && (card || groups.some((group) => group.agents.length > 0)) && (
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
          agents={others.map(wheelAgent)}
          projects={groups.map(ringOf)}
          project={(groups.find((group) => group.id === WHEEL_AT_HAND) ?? groups.find((group) => group.agents.length > 0))?.id}
          chosen={current ?? undefined}
          // Its state is a sign of the wheel's. Still at rest: many moving faces would cost the page its frames.
          renderHead={(agent) => faceOf({ name: agent.name, state: 'idle' }, 'wheel', undefined, agent.state !== 'idle')}
          add={card?.after}
          onChoose={onChoose}
          onMenu={onMenu}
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
