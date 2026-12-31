'use client';

/**
 * The arrangement cards of the call's mission, while no page shows its
 * conversation: the person asks by voice from wherever they are, and the card
 * they must tap comes to them. It applies to the view it was made for, which
 * it names when that is not the page on screen.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { DockedCardProvider } from '@/components/chat/docked-card';
import { LayoutProposalCard } from '@/components/chat/layout-proposal-card';
import { useWorkspaceLayout } from '@/components/workspace-layout-provider';
import { formatTime } from '@/lib/intl';
import { t } from '@/lib/i18n';
import { fetchLayoutProposals, type LayoutProposalView } from '@/lib/layout-proposals';
import { sseOn } from '@/lib/sse-stream';
import { isConversationShown, subscribeShownConversations } from '@/lib/voice/shown';

/** What arranges the screen. A page to open is the call's own business (`ui_navigate`). */
const KINDS: ReadonlySet<string> = new Set(['widgets', 'islands', 'island-arrangement', 'nav']);
/** How long a decided card stays, to show what became of it. */
const LINGER_MS = 4_000;
/** A card this much older than the call is not one it asked for; the two clocks may differ. */
const BEFORE_CALL_MS = 5 * 60_000;
/** For an event the stream missed. */
const POLL_MS = 20_000;

function viewOf(payload: unknown): string | null {
  const view = payload && typeof payload === 'object' ? (payload as { view?: unknown }).view : null;
  return typeof view === 'string' ? view : null;
}

export function CallLayoutCards({ missionId, draftKey }: { missionId: string; draftKey: string | null }): ReactElement | null {
  const { view } = useWorkspaceLayout();
  const here = useSyncExternalStore(subscribeShownConversations, () => isConversationShown({ missionId, draftKey }), () => false);
  const [cards, setCards] = useState<LayoutProposalView[]>([]);
  const [since] = useState(() => Date.now() - BEFORE_CALL_MS);
  const asked = useRef(0);

  const refresh = useCallback(async () => {
    const turn = ++asked.current;
    try {
      const all = await fetchLayoutProposals(missionId);
      if (turn !== asked.current) return;
      setCards((before) => all.filter((p) => KINDS.has(p.kind) && p.missionId === missionId && p.createdAt >= since
        && (p.status === 'pending' || (before.some((b) => b.id === p.id) && Date.now() - (p.resolvedAt ?? 0) < LINGER_MS))));
    } catch { /* the next event or beat asks again */ }
  }, [missionId, since]);

  useEffect(() => {
    void refresh();
    const offs = [
      sseOn('event', (event) => {
        const data = String((event as MessageEvent).data ?? '');
        if (data.includes('"layout_proposal') && data.includes(missionId)) void refresh();
      }),
      sseOn('notifications_changed', () => void refresh()),
    ];
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => { for (const off of offs) off(); clearInterval(timer); };
  }, [missionId, refresh]);

  const decided = cards.some((p) => p.status !== 'pending');
  useEffect(() => {
    if (!decided) return;
    const timer = setTimeout(() => void refresh(), LINGER_MS + 100);
    return () => clearTimeout(timer);
  }, [decided, cards, refresh]);

  if (here || cards.length === 0) return null;
  return (
    <section
      aria-label={t('call.cards.label')}
      aria-live="polite"
      data-timon-call-cards
      // Over the call's frame, under the dialogs.
      className="fixed right-3 z-[46] flex max-h-[70dvh] w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto"
      style={{ top: 'calc(var(--timon-topbar-h, 3rem) + 0.75rem)' }}
    >
      <DockedCardProvider value>
        {cards.map((proposal) => {
          const target = viewOf(proposal.payload);
          return (
            <div key={proposal.id} className="shrink-0 rounded-xl bg-popover p-3.5 text-popover-foreground shadow-elev-3">
              {target && target !== view && (
                <p className="mb-2 text-[11.5px] text-muted-foreground [overflow-wrap:anywhere]">{t('call.cards.otherPage', { view: target })}</p>
              )}
              <LayoutProposalCard proposal={proposal} time={formatTime(proposal.createdAt)} />
            </div>
          );
        })}
      </DockedCardProvider>
    </section>
  );
}
