'use client';

/**
 * The single bar of a phone and the sheet it opens (`lib/phone-bar.ts`): a way
 * back where a page has one above it, the agent on screen, then what must stay
 * in reach (the bell) and the menu; under them, the name of what is on screen.
 * A tap on the agent or on that name opens the rest — the conversation's tools
 * and the island tabs — which used to be two more rows above the thread. The
 * other agents are in the corner of the thumb (`phone-wheel.tsx`).
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useWheelHeight } from '@/components/kit/product/agent-wheel-view';
import { PhoneAgents } from '@/components/phone-agents';
import { PhonePanel, phonePanelId } from '@/components/phone-panel';
import { t } from '@/lib/i18n';
import { phoneBarHostRef, setPhonePanel, usePhoneBar } from '@/lib/phone-bar';
import { usePhoneHand, usePhoneHeight } from '@/lib/phone-hand';
import { cn } from '@/lib/utils';

/** The browser's own answer where it has one: `history.length` also counts what is ahead and other sites. */
function canGoBack(): boolean {
  const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
  return nav?.canGoBack ?? window.history.length > 1;
}

const BACK = '-ml-1.5 grid h-11 w-9 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';

/**
 * On a page under another one only (`/marketplace/skills/…`): everywhere else the
 * logotype beside it leads home and the menu to the other pages. Back where
 * there is something behind, else to the page above.
 */
export function PhoneBackButton() {
  const router = useRouter();
  const pathname = usePathname() ?? '/';
  const [behind, setBehind] = useState(false);
  useEffect(() => { setBehind(canGoBack()); }, [pathname]);
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const icon = <ArrowLeft className="size-5" />;
  return behind ? (
    <button type="button" data-phone-back="" onClick={() => router.back()} aria-label={t('phoneBar.back')} title={t('phoneBar.back')} className={BACK}>
      {icon}
    </button>
  ) : (
    <Link prefetch={false} href={`/${parts[0]}`} data-phone-back="" aria-label={t('phoneBar.back')} className={BACK}>
      {icon}
    </Link>
  );
}

/** Where the shown card stands among those a swipe turns to. The sheet names them; this only situates. */
function SwipeDots({ count, position }: { count: number; position: number }) {
  return (
    <span aria-hidden data-phone-dots="" className="pointer-events-none absolute inset-x-16 bottom-0.5 flex justify-center gap-1">
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          data-current={index === position || undefined}
          className={cn(
            'h-1 min-w-0 rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none',
            index === position ? 'w-3 shrink-0 bg-foreground/70' : 'w-1 bg-muted-foreground/40',
          )}
        />
      ))}
    </span>
  );
}

/**
 * The agents, and the end of the bar. The bar's own agents give their place to
 * the chat card on screen (`PhoneBarAgents`), and stay mounted: a swipe from
 * card to card goes from one to the other and back.
 */
export function PhoneBarRow() {
  const { card } = usePhoneBar();
  return (
    <>
      <div data-phone-agents="" className="flex min-w-0 flex-1 items-center gap-1">
        <PhoneAgents hidden={card} />
        <div ref={phoneBarHostRef.agents} data-phone-card="" className="contents" />
      </div>
      <div ref={phoneBarHostRef.items} data-phone-items="" className="relative z-10 flex shrink-0 items-center gap-0.5 empty:hidden" />
    </>
  );
}

/**
 * Over the page, where the button of the agents floats while no composer holds
 * it. Its centre is the one it has in a composer, or a swipe to a column would
 * make it jump; the visible height, not the window's, keeps it above an
 * iPhone's keyboard. Or at the height where the person put it. Painted beside
 * the header, whose bar slides away.
 */
export function PhoneCorner() {
  const hand = usePhoneHand();
  const height = useWheelHeight(usePhoneHeight());
  return (
    <div
      ref={phoneBarHostRef.corner}
      data-phone-corner=""
      className={cn(
        'fixed z-[16] empty:hidden',
        height === null ? 'top-[calc(var(--timon-vvt,0px)+var(--timon-vvh,100dvh)-var(--timon-phone-corner-b))] -translate-y-full' : '-translate-y-1/2',
        hand === 'left' ? 'left-[var(--timon-phone-corner-x)]' : 'right-[var(--timon-phone-corner-x)]',
      )}
      style={height === null ? undefined : { top: `calc(var(--timon-vvt, 0px) + ${height}px)` }}
    />
  );
}

/**
 * Under that line, on the whole width: the name of what is on screen. The
 * title of the conversation, or the column or card a swipe turned to; it opens
 * the same sheet as the agent. Never empty beside a swipe: the line coming and
 * going would move the page under the finger. Then the dots of the cards.
 */
export function PhoneBarTitle() {
  const { conversation, tabs, column, open } = usePhoneBar();
  const title = column
    ?? (conversation ? (conversation.titleShown !== false && conversation.title) || t('phoneBar.conversation') : tabs?.shown);
  const expanded = open === 'sheet';
  return (
    <>
      {title !== undefined && (
        <button
          type="button"
          data-phone-title=""
          // No name while the plugin of a card is still on its way.
          aria-label={title ? t('phoneBar.open', { name: title }) : t('phoneBar.sheet')}
          aria-expanded={expanded}
          aria-controls={phonePanelId('sheet')}
          onClick={() => setPhonePanel(expanded ? null : 'sheet')}
          // The room under the words is the dots'.
          className="flex h-8 w-full touch-manipulation items-center px-3 pb-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span className="min-w-0 truncate text-[14px] font-medium leading-5 text-foreground">{title}</span>
        </button>
      )}
      {tabs && tabs.position !== null && <SwipeDots count={tabs.count} position={tabs.position} />}
    </>
  );
}

/** One group of the sheet, gone while nothing fills it. */
function Section({ caption, filled, children }: { caption: string; filled: string; children: ReactNode }) {
  return (
    <section aria-label={caption} className={cn('flex flex-col gap-1.5', filled)}>
      <h2 className="truncate px-1 text-[11.5px] font-medium text-muted-foreground">{caption}</h2>
      {children}
    </section>
  );
}

/**
 * What the bar opens. Always mounted, so the pieces painted into it keep their
 * state between two openings; `hidden` while closed.
 */
export function PhoneBarSheet() {
  const { conversation, tabs } = usePhoneBar();
  const pathname = usePathname();
  // Gone to what was picked: another page, another agent, another tab.
  const place = `${pathname}\n${conversation?.agent ?? ''}\n${tabs?.shown ?? ''}`;
  const lastPlace = useRef(place);
  useEffect(() => {
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    setPhonePanel(null);
  }, [place]);
  return (
    <PhonePanel name="sheet" label={t('phoneBar.sheet')}>
      <Section caption={[conversation?.project, conversation?.title].filter(Boolean).join(' · ') || t('phoneBar.conversation')} filled="[&:not(:has([data-phone-tools]>*))]:hidden">
        <div className="flex flex-col gap-1">
          <div ref={phoneBarHostRef.tools} data-phone-tools="" className="flex flex-col gap-1 empty:hidden" />
          <div ref={phoneBarHostRef.pins} data-phone-tools="" className="flex flex-col gap-1 empty:hidden" />
        </div>
      </Section>
      <Section caption={t('phoneBar.tabs')} filled="[&:not(:has([role=tab]))]:hidden">
        <div ref={phoneBarHostRef.tabs} />
      </Section>
    </PhonePanel>
  );
}
