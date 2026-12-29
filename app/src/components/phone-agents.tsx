'use client';

/**
 * The agents on the single bar of a phone (`lib/phone-bar.ts`): the one on
 * screen with its name, then the others at hand (`lib/phone-agents.ts`: the
 * pinned ones and those in a conversation with the person) as a stack, three
 * faces at most and a number. A tap on the stack opens the panel of the whole
 * group, with what each does. Every other agent is where it is on a computer:
 * the Agents page, the "+" of a chat card.
 *
 * With `card`, the agents of the chat card on screen that are not at hand have
 * their own section in the panel, which is the only row of agents the card has
 * on a phone. All of the card's agents change its conversation, and keep the
 * face, the name and the menu they have there; the others lead to their chat.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Pin, PinOff, Users, X } from 'lucide-react';
import { AgentHead, glyphOf, showsMascot, useAgentIdentities } from '@/components/agent-avatar';
import { FaceAgent } from '@/components/agent-face';
import { useMenuPress } from '@/components/chat/chat-column-menu';
import { ChatLink } from '@/components/chat/chat-link';
import { FileContextMenu, type FileMenuItem } from '@/components/chat/file-context-menu';
import { PhonePanel, phonePanelId } from '@/components/phone-panel';
import { PhoneFace, PhonePill, type PhoneFaceSize } from '@/components/phone-pill';
import { useStripClosed } from '@/hooks/use-strip-closed';
import { useStripRow } from '@/hooks/use-strip-row';
import { activeAgentsNow, useActiveAgents } from '@/lib/active-agents';
import { STATE_VISUALS, type ActiveAgent, type ActiveState } from '@/lib/agent-state';
import { chatHref } from '@/lib/chat-island-params';
import { t } from '@/lib/i18n';
import type { Visage } from '@/lib/installed-agents';
import { phoneAgents, stackFaces, tightBar } from '@/lib/phone-agents';
import { setPhonePanel, usePhoneBar } from '@/lib/phone-bar';
import { closeTab, updateClosedTabs } from '@/lib/strip-closed';
import { parsePinnedTabs, setPinnedTab, withPinnedTabs } from '@/lib/strip-tabs';
import { cn } from '@/lib/utils';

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

const GRID = 'grid grid-cols-4 gap-1';
const CELL = 'flex w-full min-w-0 touch-manipulation select-none flex-col items-center gap-1 rounded-xl px-1 py-2 no-underline outline-none transition-colors [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

/** Measured before the paint: the name never shows cut and then whole. */
function useStackFaces(count: number, name: string, hidden: boolean): { faces: number; tight: boolean; nameRef: RefObject<HTMLSpanElement | null>; endRef: RefObject<HTMLSpanElement | null> } {
  const nameRef = useRef<HTMLSpanElement>(null);
  const endRef = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ room: 0, name: 0 });
  useLayoutEffect(() => {
    const bar = endRef.current?.closest<HTMLElement>('[data-phone-agents]');
    if (hidden || !bar) return undefined;
    // `scrollWidth`: the whole name, even while it is cut.
    const measure = () => {
      const next = { room: bar.clientWidth, name: nameRef.current?.scrollWidth ?? 0 };
      setSize((last) => (last.room === next.room && last.name === next.name ? last : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    // Its words change size when the font arrives.
    if (nameRef.current) observer.observe(nameRef.current);
    return () => observer.disconnect();
  }, [name, hidden]);
  return { faces: stackFaces({ ...size, count }), tight: tightBar({ ...size, count }), nameRef, endRef };
}

/** `hidden`: gives the bar to another one, and stays mounted to be back at once. */
export function PhoneAgents({ card, hidden = false }: { card?: PhoneCardAgents; hidden?: boolean }): ReactNode {
  const { conversation, open, hosts } = usePhoneBar();
  const { agents: configured, identityOf } = useAgentIdentities();
  const active = useActiveAgents();
  const closed = useStripClosed(active);
  const { raw: row, ready, update } = useStripRow();
  const [menu, setMenu] = useState<{ agent: ActiveAgent; x: number; y: number } | null>(null);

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
  const { faces, tight, nameRef, endRef } = useStackFaces(others.length, name, hidden);
  if (hidden) return null;

  const faceOf = (entry: ActiveAgent, size: PhoneFaceSize, ring?: string, live = true): ReactNode => {
    const visage = onCard.get(entry.name)?.visage;
    if (visage) {
      // The face stands alone here: its initial is the name people read, not
      // the identifier, whose first letter a whole project may share.
      const face = visage.glyphe.toUpperCase() === glyphOf(entry.name) ? { ...visage, glyphe: glyphOf(nameOf(entry.name)) } : visage;
      return <PhoneFace color={visage.couleur} bare={!!visage.look} size={size} state={entry.state} ring={ring}><FaceAgent visage={face} agent={entry.name} live={live} /></PhoneFace>;
    }
    const identity = identityOf(entry.name);
    return <PhoneFace color={identity.accent} bare={showsMascot(identity)} size={size} state={entry.state} ring={ring}><AgentHead identity={identity} px={size === 'lg' ? 44 : 32} live={live} /></PhoneFace>;
  };

  const count = (state: ActiveState) => entries.filter((entry) => entry.state === state).length;
  const summary = [
    count('needs_action') > 0 && t('phoneBar.agentsWaiting', { count: count('needs_action') }),
    count('thinking') > 0 && t('phoneBar.agentsWorking', { count: count('thinking') }),
  ].filter(Boolean).join(' · ');
  const expanded = open === 'agents';

  const cell = (entry: ActiveAgent) => {
    const own = card && onCard.has(entry.name) ? card : null;
    const openMenu = own?.onContextMenu;
    return (
      <AgentCell
        key={entry.name}
        entry={entry}
        name={nameOf(entry.name)}
        // Still at rest: many moving faces would cost the page its frames.
        face={faceOf(entry, 'lg', entry.name === current ? 'ring-muted' : 'ring-popover', entry.state !== 'idle')}
        current={entry.name === current}
        onPick={entry.name === current ? () => {} : own ? () => own.onSelect(entry.name) : undefined}
        onMenu={own
          ? openMenu && ((x, y) => openMenu(entry.name, { clientX: x, clientY: y }))
          : ready ? (x, y) => setMenu({ agent: entry, x, y }) : undefined}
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

  return (
    <>
      {shown && name && <PhonePill name={name} nameRef={nameRef} tight={tight} face={faceOf(shown, 'md')} state={shown.state} />}
      <span ref={endRef} className="min-w-0 flex-1" />
      {/* Nobody else at hand: a chat card still has its own agents, and its "+", to offer. */}
      {(others.length > 0 || card) && (
        <button
          type="button"
          data-phone-stack=""
          title={t('phoneBar.atHand')}
          aria-label={[t('phoneBar.atHand'), summary].filter(Boolean).join(' — ')}
          aria-haspopup="dialog"
          aria-expanded={expanded}
          aria-controls={phonePanelId('agents')}
          onClick={() => setPhonePanel(expanded ? null : 'agents')}
          className="flex h-11 shrink-0 items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {others.length === 0 ? (
            <span className="grid size-9 place-items-center rounded-full bg-muted text-muted-foreground"><Users className="size-4" /></span>
          ) : (
            <span className={cn('isolate flex h-9 items-center rounded-full bg-muted', tight ? 'px-1' : 'px-1.5')}>
              {others.slice(0, faces).map((entry, index) => (
                // The first one on top: the next would cover its dot.
                <span key={entry.name} data-phone-stacked={entry.name} className={cn('relative rounded-full bg-muted', index > 0 && '-ml-1.5')} style={{ zIndex: faces - index }}>
                  {faceOf(entry, 'sm')}
                </span>
              ))}
              {others.length > faces && (
                <span className={cn('pr-0.5 text-[12px] font-semibold tabular-nums text-foreground', tight ? 'pl-0.5' : 'pl-1.5')}>+{others.length - faces}</span>
              )}
            </span>
          )}
        </button>
      )}
      {hosts.panel && createPortal(
        <PhonePanel name="agents" label={t('phoneBar.atHand')}>
          {expanded && (
            <>
              <header className="flex items-baseline justify-between gap-3 px-1.5 pt-0.5">
                <h2 className="shrink-0 text-[14px] font-semibold">{t('phoneBar.atHand')}</h2>
                {summary && <p className="min-w-0 truncate text-[12px] text-muted-foreground">{summary}</p>}
              </header>
              <div className={GRID}>{entries.map(cell)}</div>
              {(cardRest.length > 0 || card?.after) && (
                <section aria-label={t('phoneBar.onCard')} className="flex flex-col gap-1.5">
                  <h3 className="px-1.5 text-[12px] font-medium text-muted-foreground">{t('phoneBar.onCard')}</h3>
                  <div className={GRID}>
                    {cardRest.map(cell)}
                    {card?.after && (
                      // The whole cell is the card's own button, whatever its size.
                      <div className={cn(CELL, 'relative [&_button]:after:absolute [&_button]:after:inset-0')}>
                        {card.after}
                        <span aria-hidden className="max-w-full truncate text-[12.5px] font-medium">{t('phoneBar.addAgent')}</span>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </PhonePanel>,
        hosts.panel,
      )}
      {menu && expanded && (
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

/** One agent of the panel: its face, its name, what it does. */
function AgentCell({ entry, name, face, current, onPick, onMenu }: {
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
      <span className="max-w-full truncate text-[12.5px] font-medium text-foreground">{name}</span>
      <span className={cn('-mt-1 max-w-full truncate text-[11px]', failed ? 'text-destructive' : visual.textClass)}>{state}</span>
    </>
  );
  const shared = {
    'data-phone-agent': entry.name,
    title: name,
    'aria-label': `${name} — ${state}`,
    'aria-current': current ? 'true' as const : undefined,
    className: cn(CELL, current ? 'bg-muted' : 'hover:bg-foreground/[0.05]'),
    ...menuPress,
  };
  return onPick
    ? <button type="button" {...shared} onClick={() => { onPick(); setPhonePanel(null); }}>{content}</button>
    // A long press opens the menu, it never lifts the link.
    : <ChatLink href={chatHref(entry.name, entry.mission_id)} draggable={false} {...shared} onClick={() => setPhonePanel(null)}>{content}</ChatLink>;
}
