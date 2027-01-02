'use client';

/**
 * The answers of a comparison, under the request in the thread: side by side
 * where each keeps a readable width, else one at a time behind tabs.
 */
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject,
} from 'react';
import { Columns3, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button, PillTabs } from '@/components/kit/actions';
import { StatusDot, type Status } from '@/components/kit/display/status-dot';
import { KIT_FOCUS } from '@/components/kit/states';
import { confirmAction } from '@/components/confirm-dialog/confirm-dialog-context';
import { useAgentTextHtml } from '@/components/chat/bubble-html';
import { ChangedFiles } from '@/components/chat/changed-files';
import { StreamingMarkdown } from '@/components/chat/streaming-markdown';
import { useLiveComparison, type Live } from '@/hooks/use-model-comparison';
import { useWorkspaceWidth } from '@/hooks/use-workspace-width';
import { useBackendCatalog } from '@/lib/backends';
import { formatElapsed } from '@/lib/elapsed';
import { t } from '@/lib/i18n';
import {
  candidateName, CompareError, discardCopies, isOpen, readAnswer, readComparison, stopCandidate,
  type Candidate, type CandidateState, type Comparison, type KeptFrom, type KeptWork,
} from '@/lib/model-comparison';
import type { PermissionView } from '@/lib/permission-card';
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

/** Draws the card of what a model at work asks to be allowed. `onGone`: nobody waits for its answer any more. */
export type DrawAsk = (ask: PermissionView, model: { missionId: string; name: string }, onGone: () => void) => ReactNode;

/** Why a gesture on the work did not go through. It stays until the next one. */
type Refusal = { title: string; message: string; files: readonly string[]; help: string | null };

export function ModelComparison({ comparison: initial, without = null, onKeep, onDiscarded, drawAsk, onPainted }: {
  comparison: Comparison;
  /** The answer shown elsewhere: no card of its own. */
  without?: string | null;
  /** Has an answer join the conversation. Absent, the cards are only read. */
  onKeep?: (comparison: Comparison, missionId: string) => Promise<void>;
  /** At work: the copies were thrown away, and this is what is left. */
  onDiscarded?: (comparison: Comparison) => void;
  drawAsk?: DrawAsk;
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
  /** Nothing was kept yet: the copies are there to be kept, or thrown away. */
  const copies = comparison.mode === 'work' && comparison.kept === null && !comparison.discarded;
  const keepable = !!onKeep && comparison.kept === null && !comparison.discarded && !outdated;
  const [discarding, setDiscarding] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const names = candidates.map((candidate) => candidateName(catalog, candidate));
  const keep = async (candidate: Candidate, name: string) => {
    if (copies && !await confirmAction({
      title: t('modelCompare.work.keepTitle', { model: name }),
      description: [
        t('modelCompare.work.keepFiles', { count: candidate.changes?.total ?? 0 }),
        t('modelCompare.work.keepOthers', { count: candidates.length - 1 }),
      ].join(' '),
      confirmLabel: t('modelCompare.work.keep'),
    })) return;
    setRefusal(null);
    setKeeping(candidate.mission_id);
    try {
      await onKeep?.(comparison, candidate.mission_id);
    } catch (err) {
      const { message } = err as Error;
      const { code, files } = err instanceof CompareError ? err : { code: null, files: [] };
      if (copies) {
        const help = code === 'compare_work_conflict' ? t('modelCompare.work.conflictHelp') : null;
        setRefusal({ title: t('modelCompare.work.notKept', { model: name }), message, files, help });
      } else toast.error(message);
      if (code === 'compare_conversation_moved') setOutdated(true);
    }
    await refresh();
    setKeeping(null);
  };
  const discard = async () => {
    if (!await confirmAction({
      title: t('modelCompare.work.discardTitle'),
      description: [
        ...(open ? [t('modelCompare.work.discardOpen')] : []), t('modelCompare.work.discardText'),
      ].join(' '),
      confirmLabel: t('modelCompare.work.discard'),
      destructive: true,
    })) return;
    setRefusal(null);
    setDiscarding(true);
    try {
      onDiscarded?.(await discardCopies(comparison));
    } catch (err) {
      setRefusal({ title: t('modelCompare.work.notDiscarded'), message: (err as Error).message, files: [], help: null });
    }
    await refresh();
    setDiscarding(false);
  };
  const [chosen, setChosen] = useState(candidates[0]!.mission_id);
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
  // Side by side they are shorter than under their tabs, and the answers then make them
  // taller again. Told at once: seen only after both, the first move of the thread, which
  // is the browser's, would read as the reader leaving the end.
  useLayoutEffect(() => { onPainted(); }, [sideBySide, onPainted]);

  return (
    <div ref={measure} className="flex w-full min-w-0 flex-col gap-3" role="group" aria-label={t('modelCompare.answers')}>
      {!sideBySide && candidates.length > 1 && (
        <PillTabs
          aria-label={t('modelCompare.answers')}
          className="w-full"
          value={chosen}
          onValueChange={(next) => { tabChosen.current = true; setChosen(next); }}
          options={candidates.map((candidate, i) => {
            const { name } = names[i]!;
            // Its card may be behind another tab, and it waits there.
            return { value: candidate.mission_id, ...(isOpen(candidate) && live[candidate.mission_id]?.asks.length ? {
              icon: <span className="size-kit-dot-size rounded-full bg-kit-state-waiting" />,
              label: <span aria-label={t('modelCompare.work.asks', { model: name })}>{name}</span>,
            } : { label: name }) };
          })}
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
            live={live[candidate.mission_id] ?? NOTHING_LIVE}
            copies={copies}
            drawAsk={drawAsk}
            // Hidden, not unmounted: what it read is still there when its tab comes back.
            hidden={!sideBySide && candidate.mission_id !== chosen}
            onChanged={refresh}
            keep={keepable ? {
              busy: keeping === candidate.mission_id, blocked: keeping !== null || discarding,
              run: () => void keep(candidate, names[i]!.name),
            } : null}
          />
        ))}
      </div>
      {refusal && <RefusalNote {...refusal} />}
      {comparison.mode === 'work' && comparison.kept === null && (
        <WorkFoot
          discarded={!!comparison.discarded}
          discarding={discarding}
          blocked={keeping !== null}
          onDiscard={() => void discard()}
        />
      )}
    </div>
  );
}

const NOTHING_LIVE: Live = { text: '', began: false, asks: [] };

/** What the person's own files went through, and the way out when no result is wanted. */
function WorkFoot({ discarded, discarding, blocked, onDiscard }: {
  discarded: boolean;
  discarding: boolean;
  blocked: boolean;
  onDiscard: () => void;
}): ReactElement {
  const words = useRef<HTMLParagraphElement>(null);
  const asked = useRef(false);
  // The button leaves with the copies: the focus it held goes to what says so.
  useEffect(() => {
    if (discarded && asked.current && document.activeElement === document.body) words.current?.focus({ preventScroll: true });
  }, [discarded]);
  return (
    <div className="flex min-h-kit-control-height flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p ref={words} role="status" tabIndex={-1} className={`min-w-0 rounded-kit-inline text-kit-ui text-muted-foreground ${KIT_FOCUS}`}>
        {t(discarded ? 'modelCompare.work.discarded' : 'modelCompare.work.untouched')}
      </p>
      {!discarded && (
        // Out by its own margin: alone on its line, its words start under those above.
        <Button variant="ghost" className="-ms-4" loading={discarding} disabled={blocked} onClick={() => { asked.current = true; onDiscard(); }}>
          {t('modelCompare.work.discard')}
        </Button>
      )}
    </div>
  );
}

function RefusalNote({ title, message, files, help }: Refusal): ReactElement {
  const note = useRef<HTMLDivElement>(null);
  // Under the cards, which may be taller than the screen.
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div ref={note} role="alert" className="flex min-w-0 gap-2.5 rounded-kit-item bg-warning/10 p-3 text-kit-ui text-foreground">
      <TriangleAlert aria-hidden className="size-kit-icon-size shrink-0 text-warning" strokeWidth={1.75} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-semibold">{title}</p>
        <p>{message}</p>
        {files.length > 0 && (
          <ul className="my-1 flex max-h-40 flex-col gap-1 overflow-y-auto text-muted-foreground">
            {files.map((file) => <li key={file} className="[overflow-wrap:anywhere]">{file}</li>)}
          </ul>
        )}
        {help && <p>{help}</p>}
      </div>
    </div>
  );
}

/** How long the answers just opened may take to be drawn, and the thread be moved for them. */
const OPENING_MS = 2_000;

/** Under the words of a kept result: the files it brought in the project, and the model they come from. */
export function KeptWorkNote({ work: { count, changes, from, among }, className }: { work: KeptWork; className?: string }): ReactElement {
  const catalog = useBackendCatalog();
  return (
    <div className={cn('flex min-w-0 flex-col items-start gap-2', className)}>
      <ChangedFiles count={count} changes={changes} inline className="max-w-full" />
      <p className="flex min-w-0 items-start gap-2 text-kit-small text-muted-foreground">
        <Columns3 aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
        {t('modelCompare.work.keptFrom', { model: candidateName(catalog, from).name, count: among })}
      </p>
    </div>
  );
}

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
    if (document.activeElement === document.body) block.current?.querySelector<HTMLElement>('[data-see-others]')?.focus({ preventScroll: true });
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
      <Button data-see-others="" variant="ghost" size="sm" className={className} loading={loading} onClick={() => void toggle()}>
        {t(comparison ? 'modelCompare.hideOthers' : 'modelCompare.seeOthers')}
      </Button>
      {comparison && <ModelComparison comparison={comparison} without={kept.missionId} onPainted={onPainted} />}
    </div>
  );
}

function AnswerCard({ candidate, name, asked, elapsed, live: { text: live, began, asks: waiting }, copies, drawAsk, hidden, onChanged, keep }: {
  candidate: Candidate;
  name: string;
  /** The model that was chosen, when another one answered. */
  asked: string | null;
  elapsed: number;
  live: Live;
  /** It works in a copy of the project, which is still there. */
  copies: boolean;
  drawAsk?: DrawAsk;
  hidden: boolean;
  onChanged: () => Promise<void>;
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
  const state: CandidateState = candidate.state === 'waiting' && (text || (copies && began)) ? 'writing' : candidate.state;
  const asks = open && drawAsk ? waiting : [];
  const changes = copies && !open ? candidate.changes ?? null : null;
  const note = state === 'failed' || state === 'quota' ? t(`modelCompare.note.${state}`)
    : answer === '' && !text ? t(`modelCompare.note.${state === 'stopped' ? 'stopped' : 'empty'}`) : null;

  const stop = async () => {
    setStopping(true);
    try {
      await stopCandidate(missionId);
      await onChanged();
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
          {/* At work, the words of any agent: it waits for the person, or works. */}
          {asks.length > 0 || (copies && state === 'writing')
            ? <StatusDot role="status" state={asks.length > 0 ? 'waiting' : 'working'} />
            : <StatusDot role="status" state={DOT[state]} label={t(`modelCompare.state.${state}`)} />}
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
      {asks.map((ask) => (
        // Made for the width of the page: in a column, the command a button covers goes under its words.
        <div key={ask.request_id} className={cn(
          '-mx-2 min-w-0 rounded-kit-item bg-warning/10 p-2 text-kit-ui [&_[data-card-actions]_button]:h-auto [&_[data-card-actions]_button]:min-h-7',
          '[&_[data-card-actions]_button]:max-w-full [&_[data-card-actions]_button]:flex-wrap [&_[data-card-actions]_button]:justify-start [&_[data-card-actions]_button]:gap-y-0 [&_[data-card-actions]_button]:px-2 [&_[data-card-actions]_button]:py-1',
          '[&_[data-approval-motif]]:max-w-full [&_[data-approval-motif]]:whitespace-normal [&_[data-approval-motif]]:text-start [&_[data-approval-motif]]:[overflow-wrap:anywhere]',
        )}>
          {drawAsk?.(ask, { missionId, name }, () => void onChanged())}
        </div>
      ))}
      {changes && <ChangedFiles count={changes.total} changes={changes} />}
      {copies && !open && !changes && (
        <p className="flex flex-wrap items-center gap-2 text-kit-small text-muted-foreground">
          {t('modelCompare.work.unreadable')}
          <Button variant="link" onClick={() => void onChanged()}>{t('modelCompare.retry')}</Button>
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
                // Until its whole text is read, and for good when it has none. Nor work nobody could read first.
                disabled={!keep.busy && (keep.blocked || state !== 'done' || !answer || (copies && !changes))}
                onClick={keep.run}
              >
                {t(copies ? 'modelCompare.work.keep' : 'modelCompare.keep')}
              </Button>
            )}
        </div>
      )}
    </section>
  );
}
