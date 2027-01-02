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
import type { Reply } from '@/components/kit/conversation/decision-card';
import { onAccountSwitch } from '@/lib/account-change';
import { answerQuestion, askAgent, type PendingQuestion } from '@/lib/ask-agent';
import { cardText, optionActor } from '@/lib/ask-user-answers';
import { t } from '@/lib/i18n';

/** What was typed and has not left, by agent: closing the box loses nothing. The chat keeps its own drafts. */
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
  const [sending, setSending] = useState<Readonly<Record<string, Intent>>>({});
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  // At once, before any render: a second tap finds the first one.
  const busy = useRef(new Set<string>());
  const shown = useRef<string | null>(null);
  shown.current = open ? agent : null;

  const recipient = recipients.find((one) => one.id === agent) ?? { id: agent, name: agent };
  const write = (to: string, text: string): void => {
    if (text) drafts.set(to, text);
    else drafts.delete(to);
    redraw((n) => n + 1);
  };
  const said = (message: string, mission: string): void => {
    toast.success(message, { action: { label: t('kitConversation.expand'), onClick: () => onOpenConversation(agent, mission) } });
    if (shown.current === agent) onClose();
  };
  /** In the box, or aloud once it is closed. */
  const failed = (error: string): void => {
    setErrors((now) => ({ ...now, [agent]: error }));
    if (shown.current !== agent) toast.error(`${recipient.name} · ${error}`);
  };
  /** One at a time for each agent. */
  const once = async (intent: Intent, run: () => Promise<void>): Promise<void> => {
    if (busy.current.has(agent)) return;
    busy.current.add(agent);
    setSending((now) => ({ ...now, [agent]: intent }));
    setErrors(({ [agent]: _, ...now }) => now);
    try {
      await run();
    } finally {
      busy.current.delete(agent);
      setSending(({ [agent]: _, ...now }) => now);
    }
  };

  const submit = (intent: Intent, text: string) => once(intent, async () => {
    const words = text.trim();
    const sent = await askAgent(agent, missionId, intent === 'inform' ? `${t('phoneBar.informed')}\n\n${words}` : words);
    if (!sent.ok) { failed(sent.error); return; }
    write(agent, '');
    said(t('phoneBar.sent', { name: recipient.name }), sent.missionId);
  });
  const answer = (asked: PendingQuestion, replies: readonly Reply[]) => once('ask', async () => {
    const settled = await answerQuestion(asked, replies);
    if (settled.status === 'done') said(t('phoneBar.answered', { name: recipient.name }), asked.missionId);
    else if (settled.status === 'failed') failed(settled.error);
    else {
      // Answered elsewhere meanwhile, or no longer asked.
      toast.info(t('chatSurface.requestExpired'));
      if (shown.current === agent) onClose();
    }
  });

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
      sending={sending[agent]}
      error={errors[agent]}
      onOpenConversation={() => { onClose(); onOpenConversation(agent, question?.missionId ?? missionId); }}
      question={question && (
        <DecisionCard
          key={question.id}
          focusOnArrival
          className="bg-transparent p-0 pb-2"
          busy={!!sending[agent]}
          error={errors[agent]}
          questions={question.questions.map((q) => ({
            title: q.question,
            multiSelect: q.multiSelect,
            options: q.options?.map((option) => ({
              label: cardText(option.label, option.labelKey),
              description: option.description && cardText(option.description, option.descriptionKey),
              actor: optionActor(option) ?? undefined,
            })),
          })) as unknown as Questions}
          onAnswers={(replies) => void answer(question, replies)}
        />
      )}
    />
  );
}
