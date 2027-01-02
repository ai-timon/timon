'use client';

/**
 * The answers of a comparison, under the request in the thread: side by side
 * where each keeps a readable width, else one at a time behind tabs.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react';
import { toast } from 'sonner';
import { Button, PillTabs } from '@/components/kit/actions';
import { StatusDot, type Status } from '@/components/kit/display/status-dot';
import { useAgentTextHtml } from '@/components/chat/bubble-html';
import { StreamingMarkdown } from '@/components/chat/streaming-markdown';
import { useLiveComparison } from '@/hooks/use-model-comparison';
import { useWorkspaceWidth } from '@/hooks/use-workspace-width';
import { useBackendCatalog } from '@/lib/backends';
import { formatElapsed } from '@/lib/elapsed';
import { t } from '@/lib/i18n';
import {
  candidateName, CompareError, isOpen, readAnswer, readComparison, stopCandidate,
  type Candidate, type CandidateState, type Comparison, type KeptFrom,
} from '@/lib/model-comparison';
import { cn } from '@/lib/utils';

/** Under it, a column of text is cut into too many lines to be compared. */
const CARD_MIN_WIDTH = 220;
/** Extra room asked before leaving the tabs: wider than a scrollbar, so one that appears under the
 *  taller cards never sends the layout back and forth. */
const SCROLLBAR_ROOM = 24;
const CARD_GAP = 12;

const DOT: Record<CandidateState, Status> = {
  waiting: 'idle', writing: 'working', done: 'done', failed: 'blocked', stopped: 'idle', quota: 'blocked',
};

export function ModelComparison({ comparison: initial, without = null, onKeep, onPainted }: {
  comparison: Comparison;
  /** The answer shown elsewhere: no card of its own. */
  without?: string | null;
  /** Has an answer join the conversation. Absent, the cards are only read. */
  onKeep?: (comparison: Comparison, missionId: string) => Promise<void>;
  /** The answers changed height: the page keeps the thread at its end. */
  onPainted: () => void;
}): ReactElement {
  const { comparison, readAt, live, refresh } = useLiveComparison(initial);
  const catalog = useBackendCatalog();
  const { width, measure } = useWorkspaceWidth(false);
  const candidates = comparison.candidates.filter(({ mission_id }) => mission_id !== without);
  const [keeping, setKeeping] = useState<string | null>(null);
  /** The daemon found the conversation changed: it would refuse every answer. */
  const [outdated, setOutdated] = useState(false);
  const keepable = !!onKeep && comparison.kept === null && !outdated;
  const keep = async (missionId: string) => {
    setKeeping(missionId);
    try {
      await onKeep?.(comparison, missionId);
    } catch (err) {
      toast.error((err as Error).message);
      if (err instanceof CompareError && err.code === 'compare_conversation_moved') setOutdated(true);
    }
    await refresh();
    setKeeping(null);
  };
  const [chosen, setChosen] = useState(candidates[0]!.mission_id);
  const names = candidates.map((candidate) => candidateName(catalog, candidate));
  const [sideBySide, setSideBySide] = useState(false);
  const cardsWidth = candidates.length * (CARD_MIN_WIDTH + CARD_GAP) - CARD_GAP;
  const fits = width >= cardsWidth + (sideBySide ? 0 : SCROLLBAR_ROOM);
  if (fits !== sideBySide) setSideBySide(fits);
  const open = candidates.some(isOpen);

  const [now, setNow] = useState(readAt);
  useEffect(() => {
    if (!open) return;
    const clock = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(clock);
  }, [open]);
  // Their height, not each new word: the cards also grow once their width is known or their text is drawn.
  const answers = useRef<HTMLDivElement>(null);
  const tabChosen = useRef(false);
  useEffect(() => {
    if (!answers.current) return;
    const grown = new ResizeObserver(() => {
      // The reader opens another answer: it is read from its start.
      if (tabChosen.current) tabChosen.current = false;
      else onPainted();
    });
    grown.observe(answers.current);
    return () => grown.disconnect();
  }, [onPainted]);

  return (
    <div ref={measure} className="flex w-full min-w-0 flex-col gap-3" role="group" aria-label={t('modelCompare.answers')}>
      {!sideBySide && candidates.length > 1 && (
        <PillTabs
          aria-label={t('modelCompare.answers')}
          className="w-full"
          value={chosen}
          onValueChange={(next) => { tabChosen.current = true; setChosen(next); }}
          options={candidates.map(({ mission_id }, i) => ({ value: mission_id, label: names[i]!.name }))}
        />
      )}
      <div
        ref={answers}
        className="grid min-w-0"
        style={{ gap: CARD_GAP, gridTemplateColumns: sideBySide ? `repeat(${candidates.length}, minmax(0, 1fr))` : 'minmax(0, 1fr)' }}
      >
        {candidates.map((candidate, i) => (
          <AnswerCard
            key={candidate.mission_id}
            candidate={candidate}
            {...names[i]!}
            elapsed={candidate.duration_ms + (isOpen(candidate) ? Math.max(0, now - readAt) : 0)}
            live={live[candidate.mission_id] ?? ''}
            // Hidden, not unmounted: what it read is still there when its tab comes back.
            hidden={!sideBySide && candidate.mission_id !== chosen}
            onStopped={refresh}
            keep={keepable ? { busy: keeping === candidate.mission_id, blocked: keeping !== null, run: () => void keep(candidate.mission_id) } : null}
          />
        ))}
      </div>
    </div>
  );
}

/** How long the answers just opened may take to be drawn, and the thread be moved for them. */
const OPENING_MS = 2_000;

/** Under a kept answer: what the other models said, on demand. */
export function OtherAnswers({ missionId, kept, focusFor, className }: {
  missionId: string;
  kept: KeptFrom;
  /** The comparison an answer was just kept from on this page, until its focus is given back. */
  focusFor: RefObject<string | null>;
  /** On the action alone: the answers take the whole width. */
  className?: string;
}): ReactElement {
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [loading, setLoading] = useState(false);
  const block = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  // The button that kept the answer left with its card: the focus it held comes here, unless the
  // reader put it elsewhere meanwhile. Never in the message box: a phone would open its keyboard.
  useLayoutEffect(() => {
    if (focusFor.current !== kept.group) return;
    focusFor.current = null;
    if (document.activeElement === document.body) block.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [focusFor, kept.group]);
  const toggle = async () => {
    if (comparison) { setComparison(null); return; }
    setLoading(true);
    try {
      const found = await readComparison(missionId, kept.group);
      if (!found.candidates.some(({ mission_id }) => mission_id !== kept.missionId)) throw new Error(t('apiErrors.compare_not_found'));
      openedAt.current = Date.now();
      setComparison(found);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };
  // Read from their start, even under the last message, where the thread would stay at its end.
  const onPainted = useCallback(() => {
    const opened = block.current;
    if (!opened || Date.now() - openedAt.current > OPENING_MS) return;
    // Taller than the thread, `nearest` would settle for their end.
    const above = opened.getBoundingClientRect().top < (opened.closest('[data-chat-thread]')?.getBoundingClientRect().top ?? 0);
    opened.scrollIntoView({ block: above ? 'start' : 'nearest' });
  }, []);
  return (
    <div ref={block} className="flex w-full min-w-0 scroll-my-12 flex-col items-start gap-3">
      <Button variant="ghost" size="sm" className={className} loading={loading} onClick={() => void toggle()}>
        {t(comparison ? 'modelCompare.hideOthers' : 'modelCompare.seeOthers')}
      </Button>
      {comparison && <ModelComparison comparison={comparison} without={kept.missionId} onPainted={onPainted} />}
    </div>
  );
}

function AnswerCard({ candidate, name, asked, elapsed, live, hidden, onStopped, keep }: {
  candidate: Candidate;
  name: string;
  /** The model that was chosen, when another one answered. */
  asked: string | null;
  elapsed: number;
  live: string;
  hidden: boolean;
  onStopped: () => Promise<void>;
  /** `null`: the answer can no longer be kept. `blocked`: one of them is on its way. */
  keep: { busy: boolean; blocked: boolean; run: () => void } | null;
}): ReactElement {
  const { mission_id: missionId } = candidate;
  const open = isOpen(candidate);
  /** The whole answer once it is over; `false` when it could not be read. */
  const [answer, setAnswer] = useState<string | false | null>(null);
  const [stopping, setStopping] = useState(false);
  const load = useCallback(() => {
    setAnswer(null);
    return readAnswer(missionId).then(setAnswer, () => setAnswer(false));
  }, [missionId]);
  useEffect(() => { if (!open) void load(); }, [open, load]);

  // The journal never holds a message that was cut: what came live may say more than it does.
  const cut = !open && candidate.state !== 'done' && live.length > (answer || '').length;
  const text = typeof answer === 'string' && !cut ? answer : live;
  const blocks = useMemo(() => (open || !text ? [] : [text]), [open, text]);
  const html = useAgentTextHtml(blocks);
  // The daemon says `waiting` until its next reading: the words are already here.
  const state: CandidateState = candidate.state === 'waiting' && text ? 'writing' : candidate.state;
  const note = state === 'failed' || state === 'quota' ? t(`modelCompare.note.${state}`)
    : answer === '' && !text ? t(`modelCompare.note.${state === 'stopped' ? 'stopped' : 'empty'}`) : null;

  const stop = async () => {
    setStopping(true);
    try {
      await stopCandidate(missionId);
      await onStopped();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setStopping(false);
    }
  };

  return (
    <section
      aria-label={name}
      className={cn('min-w-0 flex-col gap-2 rounded-kit-card bg-card p-kit-card-padding dark:bg-surface-2', hidden ? 'hidden' : 'flex')}
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="min-w-0 truncate text-kit-ui font-semibold text-foreground" title={name}>{name}</h3>
        <span className="flex items-center gap-1.5 text-kit-small text-muted-foreground">
          <StatusDot role="status" state={DOT[state]} label={t(`modelCompare.state.${state}`)} />
          <span className="tabular-nums">{formatElapsed(elapsed)}</span>
        </span>
        {asked && <p className="w-full text-kit-small text-muted-foreground">{t('modelCompare.askedFor', { model: asked })}</p>}
      </header>
      {text && (
        <div className="chat-bubble min-w-0 text-[13.5px] leading-relaxed text-foreground">
          {open ? <StreamingMarkdown text={text} /> : <div dangerouslySetInnerHTML={{ __html: html }} />}
        </div>
      )}
      {note && <p className="text-kit-small text-muted-foreground">{note}</p>}
      {answer === false && (
        <p className="flex flex-wrap items-center gap-2 text-kit-small text-muted-foreground">
          {t('modelCompare.loadFailed')}
          <Button variant="link" onClick={() => void load()}>{t('modelCompare.retry')}</Button>
        </p>
      )}
      {/* The one action of the card, at the same height on every card. */}
      {(open || keep) && (
        <div className="mt-auto pt-1">
          {open
            ? <Button key="stop" className="w-full" loading={stopping} onClick={() => void stop()}>{t('modelCompare.stop')}</Button>
            : keep && (
              <Button
                key="keep"
                className="w-full"
                loading={keep.busy}
                // Until its whole text is read, and for good when it has none.
                disabled={!keep.busy && (keep.blocked || state !== 'done' || !answer)}
                onClick={keep.run}
              >
                {t('modelCompare.keep')}
              </Button>
            )}
        </div>
      )}
    </section>
  );
}
