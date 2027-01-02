'use client';

/**
 * The answers of a comparison, under the request in the thread: side by side
 * where each keeps a readable width, else one at a time behind tabs.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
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
import { candidateName, isOpen, readAnswer, stopCandidate, type Candidate, type CandidateState, type Comparison } from '@/lib/model-comparison';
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

export function ModelComparison({ comparison: initial, onPainted }: {
  comparison: Comparison;
  /** The answers changed height: the page keeps the thread at its end. */
  onPainted: () => void;
}): ReactElement {
  const { comparison, readAt, live, refresh } = useLiveComparison(initial);
  const catalog = useBackendCatalog();
  const { width, measure } = useWorkspaceWidth(false);
  const { candidates } = comparison;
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
      {!sideBySide && (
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
          />
        ))}
      </div>
    </div>
  );
}

function AnswerCard({ candidate, name, asked, elapsed, live, hidden, onStopped }: {
  candidate: Candidate;
  name: string;
  /** The model that was chosen, when another one answered. */
  asked: string | null;
  elapsed: number;
  live: string;
  hidden: boolean;
  onStopped: () => Promise<void>;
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
      {open && (
        <div className="mt-auto pt-1">
          <Button className="w-full" loading={stopping} onClick={() => void stop()}>{t('modelCompare.stop')}</Button>
        </div>
      )}
    </section>
  );
}
