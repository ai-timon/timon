/**
 * Writing to an agent from another page than its chat: where the message goes,
 * and what the agent waits for. By the chat's own ways (`mission-turn.ts`,
 * `question-forms.ts`), so its rules and the daemon's permissions hold here too.
 */
import type { DecisionProgress } from '@/components/kit/conversation/decision-card';
import { apiErrorMessage } from './api-error';
import type { AskUserQuestion } from './ask-user-answers';
import { commandReceipt, receiptText } from './chat-commands';
import { t } from './i18n';
import { fetchLatestMission } from './latest-mission';
import { missionGone } from './mission-gone';
import { sendTurn, startMission } from './mission-turn';
import { changeQuestionForm, type QuestionForm } from './question-forms';

/** `answer`: what a plugin said of the command the message was, where no conversation shows it. */
export type Asked = { ok: true; missionId: string; answer?: string } | { ok: false; error: string };

/**
 * The message goes on in the conversation the agent's chat would open: the
 * mission the feed shows (`missionId`), else its latest one. Without any, or
 * when that one is gone, it starts a mission.
 */
export async function askAgent(agent: string, missionId: string, text: string): Promise<Asked> {
  try {
    const latest = missionId ? { id: missionId } : await fetchLatestMission(agent);
    // Unknown is not "none": a new mission could be the twin of a conversation that is there.
    if (latest === undefined) return { ok: false, error: t('phoneBar.notSent') };
    let res = latest && await sendTurn(latest.id, { input: `${text}\n` });
    const goesOn = res?.ok === true;
    if (!res || await missionGone(res)) {
      res = await startMission({ agent, input: text, ...(latest ? {} : { resume_session_id: null }) });
    }
    const body: unknown = await res.json().catch(() => null);
    const receipt = res.ok ? commandReceipt(body) : null;
    // A command its plugin answered starts no mission.
    if (receipt) return { ok: true, missionId: latest?.id ?? '', answer: receiptText(receipt) };
    if (latest && goesOn) return { ok: true, missionId: latest.id };
    const started = (body as { mission_id?: unknown } | null)?.mission_id;
    return res.ok && typeof started === 'string'
      ? { ok: true, missionId: started }
      : { ok: false, error: apiErrorMessage(body, { status: res.status }) };
  } catch {
    return { ok: false, error: t('phoneBar.notSent') };
  }
}

export type PendingQuestion = { id: string; missionId: string; questions: AskUserQuestion[] };

function questionsOf(input: unknown): AskUserQuestion[] {
  const { questions, form } = (input ?? {}) as { questions?: unknown; form?: unknown };
  // A plan (`form`) has menus of its own, which only the conversation draws.
  if (form || !Array.isArray(questions) || questions.length > 4) return [];
  return questions.every((q) => typeof (q as AskUserQuestion | null)?.question === 'string') ? questions as AskUserQuestion[] : [];
}

/**
 * What a mission waits for: a question to answer here; a `decision` (a
 * permission, a plan, or what could not be read), which only its conversation
 * shows in full; `null` when it no longer waits.
 */
export async function pendingQuestion(missionId: string): Promise<PendingQuestion | 'decision' | null> {
  try {
    const res = await fetch(`/api/ui/permissions?${new URLSearchParams({ mission_id: missionId })}`, { cache: 'no-store' });
    const { pending } = await res.json() as { pending?: Array<{ id: string; tool_name?: string; input?: unknown }> };
    if (!res.ok || !Array.isArray(pending)) return 'decision';
    for (const card of pending) {
      const questions = card.tool_name === 'ask_user' ? questionsOf(card.input) : [];
      if (questions.length) return { id: card.id, missionId, questions };
    }
    return pending.length ? 'decision' : null;
  } catch {
    return 'decision';
  }
}

/** The form the chat holds of a question (`question-forms.ts`), as the library's card shows it. */
export function progressOf({ questions, picks, custom, tab }: QuestionForm): DecisionProgress {
  return {
    index: tab,
    answers: questions.map(({ question, options = [] }) => ({
      selected: [picks[question] ?? []].flat().map((label) => options.findIndex((option) => option.label === label)).filter((option) => option >= 0),
      // The key is any wording an agent chose: "toString" must not read what every object inherits.
      text: Object.hasOwn(custom, question) ? custom[question]! : '',
    })),
  };
}

/** What the person does on the card, kept in that form: the chat shows it too, and closing the box loses nothing. */
export function keepProgress(id: string, { answers, index }: DecisionProgress): void {
  changeQuestionForm(id, ({ questions }) => ({
    tab: index,
    picks: Object.fromEntries(questions.map((q, at) => {
      const labels = answers[at]!.selected.map((option) => q.options![option]!.label);
      return [q.question, q.multiSelect ? labels : labels[0] ?? ''];
    })),
    custom: Object.fromEntries(questions.map((q, at) => [q.question, answers[at]!.text])),
  }));
}
