'use client';

/**
 * The person's steps waiting for the signed-in person, above the board, and
 * the dialog each is answered in. Their own way in: a step names its
 * assignee, who may hold no right on the chain's tasks, so the board's cards
 * (read through the task routes) may never show them their step. Everything
 * here is read and sent through the session-only step routes, which show a
 * step to its assignee or a superadmin alone.
 *
 * Only the steps assigned to the viewer are listed: a superadmin, who may
 * answer any, reaches the others from their cards. A step named by the
 * address (`linkedId`, where the notification leads) opens its dialog
 * whoever it waits for: the daemon decides whether it is shown.
 */
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { UserRound } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/intl';
import { listHumanSteps, type AwaitingPerson, type HumanStepView } from './human-step-api';
import { HumanStepSection } from './human-step-section';

/** How often the list is read again: a step opens when a chain reaches it. */
const POLL_MS = 15_000;

/** The viewer's waiting steps, the nearest deadline first, then the oldest. */
export function inboxSteps(steps: readonly HumanStepView[], userId: string | null): HumanStepView[] {
  if (!userId) return [];
  return steps
    .filter((s) => s.open && s.assignee_user_id === userId)
    .sort((a, b) => (a.deadline_at ?? Infinity) - (b.deadline_at ?? Infinity) || a.opened_at - b.opened_at);
}

export function HumanStepInbox({ userId, linkedId, onLinkClosed, onAnswered }: {
  /** The signed-in account; `null` while it is read: nothing is listed. */
  userId: string | null;
  /** The step the address names, opened at once. */
  linkedId: string | null;
  /** Takes the step out of the address once its dialog closes. */
  onLinkClosed: () => void;
  /** The board reads its tasks again: the chain moved on. */
  onAnswered?: () => void;
}): ReactElement | null {
  const [steps, setSteps] = useState<HumanStepView[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);

  const read = useCallback(async () => {
    const listed = await listHumanSteps();
    if (listed) setSteps(listed);
  }, []);
  useEffect(() => {
    void read();
    const id = setInterval(() => { void read(); }, POLL_MS);
    return () => clearInterval(id);
  }, [read]);

  const mine = inboxSteps(steps, userId);
  const openId = chosen ?? linkedId;
  const opened = openId ? steps.find((s) => s.id === openId) ?? null : null;
  // Before the list answers, a linked step is opened by its id alone: its
  // form names the step once read.
  const awaiting: AwaitingPerson | null = openId
    ? { id: openId, step_id: opened?.step_id ?? '', deadline_at: opened?.deadline_at ?? null, can_answer: true }
    : null;

  function close() {
    if (chosen === null && linkedId !== null) onLinkClosed();
    setChosen(null);
  }

  return (
    <>
      {mine.length > 0 && (
        <div data-human-inbox className="flex flex-wrap items-center gap-2 pb-3">
          <span className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
            <UserRound className="size-3.5" aria-hidden />
            {t('kanbanPipelines.humanInbox.title', { count: mine.length })}
          </span>
          {mine.map((step) => (
            <button
              key={step.id}
              type="button"
              data-human-inbox-step={step.id}
              onClick={() => setChosen(step.id)}
              className="flex min-w-0 max-w-[28rem] items-center gap-1 rounded-md bg-warning/10 px-2 py-1 text-left text-[12px] font-medium text-warning hover:bg-warning/20"
            >
              <span className="min-w-0 truncate">
                {t('kanbanPipelines.humanInbox.item', { title: step.root_title ?? step.task_title ?? step.step_id, step: step.step_id })}
                {step.deadline_at !== null && (
                  <span className="font-normal">
                    {' · '}{t('kanbanPipelines.boardCard.personDeadline', { date: formatDateTime(step.deadline_at, { dateStyle: 'short', timeStyle: 'short' }) })}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
      {awaiting && (
        <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
          <DialogContent className="max-w-lg">
            <DialogTitle className="text-sm">{opened?.root_title ?? opened?.task_title ?? t('kanbanPipelines.humanInbox.dialogTitle')}</DialogTitle>
            <DialogDescription className="sr-only">{t('kanbanPipelines.humanInbox.dialogTitle')}</DialogDescription>
            <HumanStepSection
              key={awaiting.id}
              awaiting={awaiting}
              onClosed={() => {
                close();
                void read();
                onAnswered?.();
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
