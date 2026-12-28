'use client';

/**
 * The single bar of a phone and the sheet it opens (`lib/phone-bar.ts`): a way
 * back where a page has one above it, the agents as a row of faces, then what
 * must stay in reach (the bell, a quota near its limit) and the menu. A tap on
 * the active face opens the rest — the conversation's tools and the island
 * tabs — which used to be two more rows above the thread.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useAgentIdentities, AgentHead, showsMascot } from '@/components/agent-avatar';
import { PHONE_SHEET_ID, PhoneFace, PhonePill, PhoneRail } from '@/components/phone-pill';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { phoneBarHostRef, setPhoneSheetOpen, usePhoneBar } from '@/lib/phone-bar';
import { cn } from '@/lib/utils';

/** The browser's own answer where it has one: `history.length` also counts what is ahead and other sites. */
function canGoBack(): boolean {
  const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
  return nav?.canGoBack ?? window.history.length > 1;
}

const BACK = '-ml-1.5 grid h-11 w-9 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';

/**
 * On a page under another one only (`/plugins/skills/…`): everywhere else the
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
 * The row of agents, and the end of the bar. `pins`: the agents and projects of
 * the top bar's middle, which give their place to the agents of the chat card
 * on screen (`PhoneBarAgents`). They stay mounted, only hidden: a swipe from
 * card to card goes from one to the other and back.
 *
 * What is on screen without being one of them (a widget of the cockpit, an
 * agent whose tabs were taken off the bar) leads the row, name and all: it is
 * what opens the sheet.
 */
export function PhoneBarRow({ pins }: { pins: ReactNode }) {
  const { conversation, tabs } = usePhoneBar();
  const { identityOf } = useAgentIdentities({ daemonAsMain: true });
  const name = conversation?.label ?? tabs?.shown ?? '';
  const identity = conversation ? identityOf(conversation.agent) : null;
  return (
    <>
      <div
        data-phone-agents=""
        className={cn(
          'flex min-w-0 flex-1',
          '[&:has([data-phone-favourites]>*)>[data-phone-pins]]:hidden',
          '[&:has([data-phone-pill=active]:not([data-phone-fallback]))_[data-phone-fallback]]:hidden',
        )}
      >
        <div data-phone-pins="" className="flex min-w-0 flex-1">
          <PhoneRail label={t('phoneBar.projects')}>
            {name && (
              <PhonePill
                data-phone-fallback=""
                name={name}
                face={identity && <PhoneFace color={identity.accent} bare={showsMascot(identity)}><AgentHead identity={identity} px={32} /></PhoneFace>}
                active
              />
            )}
            {/* As under the bar before: no agent there, nothing of the zone. */}
            <div className="flex items-center [&:not(:has([data-agent-tab],[data-project-tab]))]:hidden">{pins}</div>
          </PhoneRail>
        </div>
        <div ref={phoneBarHostRef.agents} data-phone-favourites="" className="flex min-w-0 flex-1 empty:hidden" />
      </div>
      {tabs && tabs.position !== null && <SwipeDots count={tabs.count} position={tabs.position} />}
      <div ref={phoneBarHostRef.items} data-phone-items="" className="relative z-10 flex shrink-0 items-center gap-0.5 empty:hidden" />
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
  const { conversation, tabs, open } = usePhoneBar();
  const pathname = usePathname();
  // Gone to what was picked: another page, another agent, another tab.
  const place = `${pathname}\n${conversation?.agent ?? ''}\n${tabs?.shown ?? ''}`;
  const lastPlace = useRef(place);
  useEffect(() => {
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    setPhoneSheetOpen(false);
  }, [place]);
  useEffect(() => () => setPhoneSheetOpen(false), []);
  useEffect(() => {
    if (!open) return;
    // A menu opened from the sheet takes the key first, and says so.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setPhoneSheetOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      {open && <NativeViewCover />}
      {open && (
        <div
          aria-hidden
          data-phone-veil=""
          onClick={() => setPhoneSheetOpen(false)}
          className="absolute inset-x-0 top-full h-dvh bg-background/60 backdrop-blur-sm"
        />
      )}
      <div
        id={PHONE_SHEET_ID}
        role="dialog"
        aria-label={t('phoneBar.sheet')}
        hidden={!open}
        data-phone-sheet=""
        className={cn(
          'absolute inset-x-0 top-full max-h-[calc(var(--timon-vvh,100dvh)-var(--timon-topbar-h,3rem)-1.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain rounded-b-2xl bg-popover p-3 pb-4 shadow-elev-3',
          open && 'flex',
        )}
      >
        <Section caption={[conversation?.project, conversation?.title].filter(Boolean).join(' · ') || t('phoneBar.conversation')} filled="[&:not(:has([data-phone-tools]>*))]:hidden">
          <div ref={phoneBarHostRef.tools} data-phone-tools="" className="flex flex-col gap-1" />
        </Section>
        <Section caption={t('phoneBar.tabs')} filled="[&:not(:has([role=tab]))]:hidden">
          <div ref={phoneBarHostRef.tabs} />
        </Section>
      </div>
    </>
  );
}
