'use client';

/**
 * The library's box to write to an agent (`AskBox`), plugged in: a message goes
 * on in the agent's conversation, and a question it asks is answered in place
 * (`lib/ask-agent.ts`). The page under it stays.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AskBox, DecisionCard, type DecisionCardProps } from '@/components/kit/conversation';
import type { Recipient } from '@/components/kit/conversation/ask-box-picker';
import { onAccountSwitch } from '@/lib/account-change';
import { askAgent, keepProgress, progressOf, type PendingQuestion } from '@/lib/ask-agent';
import { cardText, optionActor } from '@/lib/ask-user-answers';
import { t } from '@/lib/i18n';
import { settleQuestionForm, useQuestionForm } from '@/lib/question-forms';

/** The message typed and not sent, by agent: closing the box loses nothing. The chat keeps its own drafts. */
const drafts = new Map<string, string>();
onAccountSwitch(() => drafts.clear());

type Questions = Extract<DecisionCardProps, { onAnswers: unknown }>['questions'];
type Intent = 'ask' | 'inform';

const noShortcut = (): boolean => false;

export function AskAgent({ agent, missionId, question, open, recipients, onRecipient, onClose, onOpenConversation }: {
  agent: string;
  /** Its conversation, `''` when the feed shows none. */
  missionId: string;
  /** What it asks; `null` to write to it. */
  question: PendingQuestion | null;
  open: boolean;
  recipients: readonly Recipient[];
  onRecipient: (agent: string) => void;
  onClose: () => void;
  onOpenConversation: (agent: string, missionId: string) => void;
}): ReactNode {
  const [, redraw] = useState(0);
  // The chat's own form of that question: what was started there is here, and the other way round.
  const form = useQuestionForm(question);
  /** What the box is about. A message and a question of the same agent each have their sending and their error. */
  const about = question?.id ?? agent;
  const [sending, setSending] = useState<Readonly<Record<string, Intent>>>({});
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  // At once, before any render: a second tap finds the first one.
  const busy = useRef(new Set<string>());
  const shown = useRef<string | null>(null);
  shown.current = open ? about : null;

  const recipient = recipients.find((one) => one.id === agent) ?? { id: agent, name: agent };
  const write = (to: string, text: string): void => {
    if (text) drafts.set(to, text);
    else drafts.delete(to);
    redraw((n) => n + 1);
  };
  const said = (message: string, mission: string): void => {
    toast.success(message, { action: { label: t('kitConversation.expand'), onClick: () => onOpenConversation(agent, mission) } });
    if (shown.current === about) onClose();
  };
  /** In the box, or aloud once it shows something else. */
  const failed = (error: string): void => {
    setErrors((now) => ({ ...now, [about]: error }));
    if (shown.current !== about) toast.error(`${recipient.name} · ${error}`);
  };
  /** One at a time for each message and each question. */
  const once = async (intent: Intent, run: () => Promise<void>): Promise<void> => {
    if (busy.current.has(about)) return;
    busy.current.add(about);
    setSending((now) => ({ ...now, [about]: intent }));
    setErrors(({ [about]: _, ...now }) => now);
    try {
      await run();
    } finally {
      busy.current.delete(about);
      setSending(({ [about]: _, ...now }) => now);
    }
  };

  const submit = (intent: Intent, text: string) => once(intent, async () => {
    const words = text.trim();
    const sent = await askAgent(agent, missionId, intent === 'inform' ? `${t('phoneBar.informed')}\n\n${words}` : words);
    if (!sent.ok) { failed(sent.error); return; }
    write(agent, '');
    said(sent.answer ?? t('phoneBar.sent', { name: recipient.name }), sent.missionId);
  });
  const answer = (asked: PendingQuestion) => once('ask', async () => {
    const settled = await settleQuestionForm(asked.id, 'submit');
    if (settled.status === 'done') said(t('phoneBar.answered', { name: recipient.name }), asked.missionId);
    else if (settled.status === 'failed') failed(settled.error);
    else {
      // Answered elsewhere meanwhile, or no longer asked.
      toast.info(t('chatSurface.requestExpired'));
      if (shown.current === about) onClose();
    }
  });
  const leaving = sending[about] ?? (form?.status === 'sending' ? 'ask' : undefined);

  return (
    <AskBox
      variant="phone"
      shortcut={noShortcut}
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      recipient={recipient}
      recipients={recipients}
      // The words follow whom they are for, unless some already wait there.
      onRecipient={({ id }) => {
        const text = drafts.get(agent);
        if (id !== agent && text && !drafts.has(id)) { write(id, text); write(agent, ''); }
        onRecipient(id);
      }}
      value={drafts.get(agent) ?? ''}
      onChange={(text) => write(agent, text)}
      onSubmit={(intent, text) => void submit(intent, text)}
      sending={leaving}
      error={errors[about]}
      onOpenConversation={() => { onClose(); onOpenConversation(agent, question?.missionId ?? missionId); }}
      question={question && form && (
        <DecisionCard
          key={question.id}
          focusOnArrival
          className="bg-transparent p-0 pb-2"
          busy={!!leaving}
          error={errors[about]}
          progress={progressOf(form)}
          onProgressChange={(progress) => keepProgress(question.id, progress)}
          questions={question.questions.map((q) => ({
            title: q.question,
            multiSelect: q.multiSelect,
            options: q.options?.map((option) => ({
              label: cardText(option.label, option.labelKey),
              description: option.description && cardText(option.description, option.descriptionKey),
              actor: optionActor(option) ?? undefined,
            })),
          })) as unknown as Questions}
          onAnswers={() => void answer(question)}
        />
      )}
    />
  );
}
