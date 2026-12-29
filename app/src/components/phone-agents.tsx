'use client';

/**
 * The agents on the single bar of a phone (`lib/phone-bar.ts`): the one on
 * screen with its name, then the others as a stack, three faces and a number.
 * A tap on the stack opens the panel of all the agents, with what each does.
 *
 * With `card`, the agents of the chat card on screen come first: they change
 * the card's conversation, and keep the face, the name and the menu they have
 * there. The others lead to their own chat.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Pin, PinOff } from 'lucide-react';
import { AgentHead, glyphOf, showsMascot, useAgentIdentities } from '@/components/agent-avatar';
import { FaceAgent } from '@/components/agent-face';
import { useMenuPress } from '@/components/chat/chat-column-menu';
import { ChatLink } from '@/components/chat/chat-link';
import { FileContextMenu } from '@/components/chat/file-context-menu';
import { PhonePanel, phonePanelId } from '@/components/phone-panel';
import { PhoneFace, PhonePill, type PhoneFaceSize } from '@/components/phone-pill';
import { useStripRow } from '@/hooks/use-strip-row';
import { useActiveAgents } from '@/lib/active-agents';
import { STATE_VISUALS } from '@/lib/agent-state';
import { chatHref } from '@/lib/chat-island-params';
import { t } from '@/lib/i18n';
import type { Visage } from '@/lib/installed-agents';
import { phoneAgents, type PhoneAgentEntry } from '@/lib/phone-agents';
import { setPhonePanel, usePhoneBar } from '@/lib/phone-bar';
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

/** Faces of the stack; the number says the rest. */
const STACKED = 3;

const GRID = 'grid grid-cols-4 gap-1';
const CELL = 'flex w-full min-w-0 touch-manipulation select-none flex-col items-center gap-1 rounded-xl px-1 py-2 no-underline outline-none transition-colors [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

/** `hidden`: gives the bar to another one, and stays mounted to be back at once. */
export function PhoneAgents({ card, hidden = false }: { card?: PhoneCardAgents; hidden?: boolean }): ReactNode {
  const { conversation, tabs, open, hosts } = usePhoneBar();
  const { agents: configured, identityOf } = useAgentIdentities();
  const active = useActiveAgents();
  const { raw: row, ready, update } = useStripRow();
  const [menu, setMenu] = useState<{ agent: string; x: number; y: number } | null>(null);
  if (hidden) return null;

  const pins = parsePinnedTabs(row);
  const current = card?.active ?? conversation?.agent ?? null;
  const onCard = new Map(card?.agents.map((agent) => [agent.name, agent] as const));
  const entries = phoneAgents({ configured, active, card: [...onCard.keys()], pins, current });
  const others = entries.filter((entry) => entry.name !== current);
  const shown = entries.find((entry) => entry.name === current);

  const nameOf = (agent: string): string => {
    const own = onCard.get(agent);
    return own && own.label !== own.name ? own.label : identityOf(agent).label;
  };
  const faceOf = (entry: PhoneAgentEntry, size: PhoneFaceSize, ring?: string, live = true): ReactNode => {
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

  const name = shown ? (card ? nameOf(shown.name) : conversation?.label ?? '') : tabs?.shown ?? '';
  const count = (state: PhoneAgentEntry['state']) => entries.filter((entry) => entry.state === state).length;
  const summary = [
    count('thinking') > 0 && t('phoneBar.agentsWorking', { count: count('thinking') }),
    count('needs_action') > 0 && t('phoneBar.agentsWaiting', { count: count('needs_action') }),
  ].filter(Boolean).join(' · ');
  const expanded = open === 'agents';

  const cell = (entry: PhoneAgentEntry) => {
    const own = card && onCard.has(entry.name) ? card : null;
    const openMenu = own?.onContextMenu;
    return (
      <AgentCell
        key={entry.name}
        entry={entry}
        name={nameOf(entry.name)}
        // Still at rest: a long list of moving faces would cost the page its frames.
        face={faceOf(entry, 'lg', entry.name === current ? 'ring-muted' : 'ring-popover', entry.state !== 'idle')}
        current={entry.name === current}
        onPick={entry.name === current ? () => {} : own ? () => own.onSelect(entry.name) : undefined}
        onMenu={own
          ? openMenu && ((x, y) => openMenu(entry.name, { clientX: x, clientY: y }))
          : ready ? (x, y) => setMenu({ agent: entry.name, x, y }) : undefined}
      />
    );
  };
  const mine = card ? entries.filter((entry) => onCard.has(entry.name)) : entries;
  const rest = card ? entries.filter((entry) => !onCard.has(entry.name)) : [];
  const pinned = menu !== null && pins.includes(menu.agent);

  return (
    <>
      {name && <PhonePill name={name} face={shown && faceOf(shown, 'md')} state={shown?.state} />}
      <span className="min-w-0 flex-1" />
      {others.length > 0 && (
        <button
          type="button"
          data-phone-stack=""
          title={t('phoneBar.allAgents')}
          aria-label={[t('phoneBar.allAgents'), summary].filter(Boolean).join(' — ')}
          aria-haspopup="dialog"
          aria-expanded={expanded}
          aria-controls={phonePanelId('agents')}
          onClick={() => setPhonePanel(expanded ? null : 'agents')}
          className="flex h-11 shrink-0 items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span className="isolate flex h-9 items-center rounded-full bg-muted px-1.5">
            {others.slice(0, STACKED).map((entry, index) => (
              // The first one on top: the next would cover its dot.
              <span key={entry.name} data-phone-stacked={entry.name} className={cn('relative rounded-full bg-muted', index > 0 && '-ml-1.5')} style={{ zIndex: STACKED - index }}>
                {faceOf(entry, 'sm')}
              </span>
            ))}
            {others.length > STACKED && (
              <span className="pl-1.5 pr-0.5 text-[12px] font-semibold tabular-nums text-foreground">+{others.length - STACKED}</span>
            )}
          </span>
        </button>
      )}
      {hosts.panel && createPortal(
        <PhonePanel name="agents" label={t('phoneBar.allAgents')}>
          {expanded && (
            <>
              <header className="flex items-baseline justify-between gap-3 px-1.5 pt-0.5">
                <h2 className="shrink-0 text-[14px] font-semibold">{t('phoneBar.agents', { count: entries.length })}</h2>
                {summary && <p className="min-w-0 truncate text-[12px] text-muted-foreground">{summary}</p>}
              </header>
              <div className={GRID}>
                {mine.map(cell)}
                {card?.after && (
                  // The whole cell is the card's own button, whatever its size.
                  <div className={cn(CELL, 'relative [&_button]:after:absolute [&_button]:after:inset-0')}>
                    {card.after}
                    <span aria-hidden className="max-w-full truncate text-[12.5px] font-medium">{t('phoneBar.addAgent')}</span>
                  </div>
                )}
              </div>
              {rest.length > 0 && (
                <section aria-label={t('phoneBar.otherAgents')} className="flex flex-col gap-1.5">
                  <h3 className="px-1.5 text-[12px] font-medium text-muted-foreground">{t('phoneBar.otherAgents')}</h3>
                  <div className={GRID}>{rest.map(cell)}</div>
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
          label={t('workingAgents.tabMenu', { name: nameOf(menu.agent) })}
          items={[{
            key: 'pin',
            label: t(pinned ? 'strip.unpin' : 'strip.pin', { name: nameOf(menu.agent) }),
            icon: pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />,
            onSelect: () => { void update((raw) => withPinnedTabs(raw, setPinnedTab(parsePinnedTabs(raw), menu.agent, !pinned))); },
          }]}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}

/** One agent of the panel: its face, its name, what it does. */
function AgentCell({ entry, name, face, current, onPick, onMenu }: {
  entry: PhoneAgentEntry;
  name: string;
  face: ReactNode;
  current: boolean;
  /** Without it, a tap goes to the agent's chat. */
  onPick?: () => void;
  onMenu?: (x: number, y: number) => void;
}) {
  const menuPress = useMenuPress(onMenu);
  const visual = STATE_VISUALS[entry.state];
  const state = t(entry.failed ? 'chatSurface.activeState.failed' : visual.labelKey);
  const content = (
    <>
      {face}
      <span className="max-w-full truncate text-[12.5px] font-medium text-foreground">{name}</span>
      <span className={cn('-mt-1 max-w-full truncate text-[11px]', entry.failed ? 'text-destructive' : visual.textClass)}>{state}</span>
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
    : <ChatLink href={chatHref(entry.name, entry.mission)} draggable={false} {...shared} onClick={() => setPhonePanel(null)}>{content}</ChatLink>;
}
