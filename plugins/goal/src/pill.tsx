/**
 * The goal of the conversation, at the foot of the composer: nothing while there
 * is none, a pill while there is one, and its detail behind a click.
 */
import { createElement, Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { Check, CirclePause, OctagonAlert, Target } from 'lucide-react';
import { AnchoredPopover, Button, cn, getLocale, useChatMission } from '@timon/ui';
import { toast } from '@timon/system';
import { duration, moment } from './format.js';
import { elapsedAt, gesture, goalOf, watchGoal, type Gesture, type Goal, type GoalReason } from './goals.js';
import { t } from './strings.js';

/** These stop on something that broke: what broke is said. */
const BROKEN: ReadonlySet<GoalReason | null> = new Set<GoalReason>(['turn_failed', 'judge_failed', 'send_failed', 'quota']);
/** A resume moves the bound that was reached. */
const BOUNDED: ReadonlySet<GoalReason | null> = new Set<GoalReason>(['turns', 'duration']);
const CLOCK_MS = 15_000;

const over = (goal: Goal): boolean => goal.state === 'met' || goal.state === 'impossible';

function useGoal(missionId: string | null): Goal | null {
  const subscribe = useCallback((listener: () => void) => (missionId ? watchGoal(missionId, listener) : () => {}), [missionId]);
  const read = (): Goal | null => goalOf(missionId);
  return useSyncExternalStore(subscribe, read, read);
}

function pillWords(goal: Goal): string {
  if (goal.state === 'paused') return t('pill.paused');
  if (goal.state === 'met') return t('pill.met');
  if (goal.state !== 'active') return t('pill.stopped');
  // None is over yet: a zero says nothing.
  if (goal.turns === 0) return '';
  return goal.maxTurns === null ? t('pill.turns', { turns: goal.turns }) : t('pill.turnsOf', { turns: goal.turns, max: goal.maxTurns });
}

function StateIcon({ goal, className }: { goal: Goal; className: string }): ReactElement {
  const Icon = goal.state === 'met' ? Check : goal.state === 'paused' ? CirclePause : goal.state === 'active' ? Target : OctagonAlert;
  return <Icon aria-hidden="true" className={className} />;
}

export function GoalPill(): ReactElement | null {
  const missionId = useChatMission()?.missionId ?? null;
  const goal = useGoal(missionId);
  // A conversation picked meanwhile opens closed: the panel is the one's it was opened on.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpenOn(null), []);
  if (!missionId || !goal) return null;
  const open = openOn === missionId;
  const words = pillWords(goal);
  const label = t('pill.open', { state: [t(`state.${goal.state}`), goal.state === 'active' ? words : ''].filter(Boolean).join(', ') });
  const attention = goal.state !== 'active' && goal.state !== 'met';
  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpenOn(open ? null : missionId)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        data-goal-state={goal.state}
        className={cn(
          'flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11.5px] tabular-nums transition-colors max-md:size-8 max-md:justify-center max-md:px-0',
          attention ? 'bg-warning/10 text-warning hover:bg-warning/20' : 'bg-foreground/[0.06] text-foreground hover:bg-foreground/[0.1]',
        )}
      >
        <StateIcon goal={goal} className={cn('size-3.5 shrink-0 max-md:size-4', goal.checking && 'motion-safe:animate-pulse')} />
        <span className="max-md:hidden [@container(max-width:520px)]:hidden">{[t('pill.name'), words].filter(Boolean).join(' · ')}</span>
      </button>
      <AnchoredPopover open={open} onClose={close} anchorRef={button} placement="above" align="end" width={340} maxHeight={480} label={t('detail.label')} focusOnOpen sheet>
        <GoalDetail key={missionId} missionId={missionId} goal={goal} onCleared={close} />
      </AnchoredPopover>
    </>
  );
}

function Figure({ name, children }: { name: string; children: ReactNode }): ReactElement {
  return (
    <div className="min-w-0 flex-1">
      <dt className="text-[11px] text-muted-foreground">{name}</dt>
      <dd className="text-[12.5px] font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function Said({ name, children }: { name: string; children: ReactNode }): ReactElement {
  return (
    <div>
      <div className="text-[11px] text-muted-foreground">{name}</div>
      {children}
    </div>
  );
}

const TEXT = 'max-h-32 overflow-y-auto whitespace-pre-wrap text-[12.5px] leading-snug [overflow-wrap:anywhere]';

export function GoalDetail({ missionId, goal, onCleared }: { missionId: string; goal: Goal; onCleared: () => void }): ReactElement {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const active = goal.state === 'active';
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, [active]);

  async function act(name: Gesture): Promise<void> {
    setBusy(true);
    const done = await gesture(missionId, name);
    setBusy(false);
    if (!done) toast.error(t('detail.failed'));
    else if (name === 'clear') onCleared();
  }

  const locale = getLocale();
  const doing = goal.checking ? 'checking' : goal.waiting ? 'waiting' : 'working';
  const attention = !active && goal.state !== 'met';
  const broken = BROKEN.has(goal.reason) && goal.detail;
  const last = goal.checks.at(-1);
  const missing = goal.state === 'met' || broken ? null : last?.unproven ? t('unproven') : last?.missing ?? null;
  return (
    <div className="flex flex-col gap-3 p-3.5">
      <div className="flex items-start gap-2">
        <StateIcon goal={goal} className={cn('mt-0.5 size-4 shrink-0', attention ? 'text-warning' : 'text-primary')} />
        <div className="min-w-0">
          <div className="text-[13px] font-semibold leading-snug">{t(`state.${goal.state}`)}</div>
          <p role="status" className="text-[12px] leading-snug text-muted-foreground">{goal.reason ? t(`reason.${goal.reason}`) : t(`doing.${doing}`)}</p>
        </div>
      </div>
      <p tabIndex={0} aria-label={t('pill.name')} className={cn(TEXT, 'rounded-lg bg-foreground/[0.04] px-3 py-2')}>{goal.condition}</p>
      <dl className="flex gap-4">
        <Figure name={t('detail.turns')}>{goal.maxTurns === null ? goal.turns : t('detail.turnsOf', { turns: goal.turns, max: goal.maxTurns })}</Figure>
        <Figure name={t('detail.time')}>{t('detail.timeOf', { spent: duration(elapsedAt(goal, now), locale), max: duration(goal.maxMs, locale) })}</Figure>
      </dl>
      {goal.state === 'met' && goal.detail && (
        <Said name={t('detail.proof')}>
          {/* code-font: the output of a tool, quoted word for word */}
          <pre tabIndex={0} className={cn(TEXT, 'mt-1 rounded-lg bg-foreground/[0.04] px-3 py-2 font-mono text-[11.5px]')}>{goal.detail}</pre>
        </Said>
      )}
      {broken && <Said name={t('detail.error')}><p className={TEXT}>{goal.detail}</p></Said>}
      {missing && <Said name={t('detail.missing')}><p className={TEXT}>{missing}</p></Said>}
      {goal.reopensAt !== null && goal.reopensAt > now && <p className="text-[12px] leading-snug text-muted-foreground">{t('detail.reopens', { at: moment(goal.reopensAt, locale) })}</p>}
      {goal.vague && !over(goal) && <p className="rounded-lg bg-warning/10 px-3 py-2 text-[12px] leading-snug text-warning">{t('vague')}</p>}
      {BOUNDED.has(goal.reason) && <p className="text-[12px] leading-snug text-muted-foreground">{t('detail.moreOnResume')}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void act('clear')}>{t('detail.clear')}</Button>
        {!over(goal) && (
          <Button type="button" size="sm" variant={active ? 'secondary' : 'default'} disabled={busy} onClick={() => void act(active ? 'pause' : 'resume')}>
            {t(active ? 'detail.pause' : 'detail.resume')}
          </Button>
        )}
      </div>
    </div>
  );
}
