'use client';

/**
 * The single bar of a phone and the sheet it opens (`lib/phone-bar.ts`): back,
 * the agent and its project, then what must stay in reach (the bell, a quota
 * near its limit) and the menu. A tap on the agent opens the rest — the
 * conversation's tools, the projects and agents, the island tabs — which used
 * to be three more rows above the thread.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import { AgentAvatar, useAgentIdentities } from '@/components/agent-avatar';
import { BrandLogo } from '@/components/brand-logo';
import { useInstance } from '@/components/instance-provider';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { phoneBarHostRef, setPhoneSheetOpen, usePhoneBar } from '@/lib/phone-bar';
import { cn } from '@/lib/utils';

const SHEET_ID = 'timon-phone-sheet';

/** The browser's own answer where it has one: `history.length` also counts what is ahead and other sites. */
function canGoBack(): boolean {
  const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
  return nav?.canGoBack ?? window.history.length > 1;
}

const BAR_BUTTON = 'grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';

/** Back where there is something behind; else home, and on the cockpit itself the logotype. */
function BackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const instance = useInstance();
  const [behind, setBehind] = useState(false);
  useEffect(() => { setBehind(canGoBack()); }, [pathname]);
  if (behind) {
    return (
      <button type="button" data-phone-back="" onClick={() => router.back()} aria-label={t('phoneBar.back')} title={t('phoneBar.back')} className={BAR_BUTTON}>
        <ArrowLeft className="size-5" />
      </button>
    );
  }
  const home = pathname === '/';
  return (
    <Link prefetch={false} href="/" data-phone-back="" aria-label={home ? `${instance.displayName} — cockpit` : t('phoneBar.back')} className={cn(BAR_BUTTON, home && 'w-11')}>
      {home ? <BrandLogo className="h-5" /> : <ArrowLeft className="size-5" />}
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

export function PhoneBarRow() {
  const { conversation, tabs, open } = usePhoneBar();
  const { identityOf } = useAgentIdentities({ daemonAsMain: true });
  const name = conversation?.label ?? tabs?.shown ?? '';
  return (
    <>
      <BackButton />
      <button
        type="button"
        data-phone-title=""
        aria-expanded={open}
        aria-controls={SHEET_ID}
        aria-label={t('phoneBar.open', { name })}
        onClick={() => setPhoneSheetOpen(!open)}
        className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
      >
        {conversation && <AgentAvatar identity={identityOf(conversation.agent)} size="sm" roleBadge={false} />}
        <span className="flex min-w-0 flex-col justify-center">
          <span className="truncate text-[13.5px] font-semibold leading-tight text-foreground">{name}</span>
          {conversation?.project && <span className="truncate text-[11px] leading-tight text-muted-foreground">{conversation.project}</span>}
        </span>
        <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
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
export function PhoneBarSheet({ projects }: { projects: ReactNode }) {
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
        id={SHEET_ID}
        role="dialog"
        aria-label={t('phoneBar.sheet')}
        hidden={!open}
        data-phone-sheet=""
        className={cn(
          'absolute inset-x-0 top-full max-h-[calc(var(--timon-vvh,100dvh)-var(--timon-topbar-h,3rem)-1.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain rounded-b-2xl bg-popover p-3 pb-4 shadow-elev-3',
          open && 'flex',
        )}
      >
        <Section caption={conversation?.title || t('phoneBar.conversation')} filled="[&:not(:has([data-phone-tools]>*))]:hidden">
          <div ref={phoneBarHostRef.tools} data-phone-tools="" className="flex flex-col gap-1" />
        </Section>
        <Section caption={t('phoneBar.projects')} filled="[&:not(:has([data-agent-tab],[data-project-tab]))]:hidden">
          <div data-phone-projects="">{projects}</div>
        </Section>
        <Section caption={t('phoneBar.tabs')} filled="[&:not(:has([role=tab]))]:hidden">
          <div ref={phoneBarHostRef.tabs} />
        </Section>
      </div>
    </>
  );
}
