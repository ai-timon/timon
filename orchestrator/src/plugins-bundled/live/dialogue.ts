/**
 * The dialogue part of Timon Live's interchangeable chain: what Timon says
 * back to a finalized turn, and the work it may propose. Any provider can
 * play it (the route hands the prompt to whatever `think` the daemon wires);
 * nothing here names one.
 *
 * The model receives the least it needs: a short role, this person's own
 * recent turns, and the projects (with their agents) this person may start
 * work on. Never another account's thread, a project's files or the global
 * history. Its answer is data, not orders: one `LIVE_REPLY {json}` line read
 * through a schema, and a proposal still goes through the ledger's checks.
 */
import { z } from 'zod';

export type DialogueTarget = { project: string; agents: string[] };
export type DialogueTurn = { role: 'user' | 'assistant'; text: string };
export type DialogueJob = { agent: string; kind: string; action: string; source: string | null; announce: 'never' | 'on_failure' };
/** `standby`: the words were not for Timon; it says nothing and waits for its name. */
export type DialogueReply = { say: string; work: { project: string; jobs: DialogueJob[] } | null; standby: boolean };

/** Turns of the thread the model sees, newest last. */
export const DIALOGUE_HISTORY = 12;
/** What a spoken reply may hold; the details stay in writing. */
export const MAX_SAY = 600;
const MAX_TARGETS = 40;
const MAX_AGENTS = 20;

const Reply = z.object({
  say: z.string().trim().max(MAX_SAY),
  standby: z.boolean().optional(),
  work: z.object({
    project: z.string().min(1).max(200),
    jobs: z.array(z.object({
      agent: z.string().min(1).max(200),
      kind: z.string().min(1).max(40),
      action: z.string().trim().min(1).max(1_000),
      source: z.string().min(1).max(500).nullable().optional(),
      announce: z.enum(['never', 'on_failure']).optional(),
    })).min(1).max(8),
  }).nullable().optional(),
})
  // Silence only on standby, and a standby proposes nothing.
  .refine((r) => (r.standby === true ? !r.work : r.say.length > 0));

const REPLY_TAG = 'LIVE_REPLY ';

/** Thrown by a `think` that has no provider able to play the dialogue right now. */
export class DialogueUnavailable extends Error {}

export function dialogueSystemPrompt(kinds: readonly string[]): string {
  return [
    'You are Timon, speaking aloud with the person in a live call while agents work for them. Speak as Timon in the first person, never about Timon.',
    'Answer in the language the person speaks. "say" is read aloud: talk the way a warm, quick colleague talks on the phone, not the way one writes.',
    'Usually one sentence, two at most. Never repeat back what the person just said; a short acknowledgement ("Okay, it\'s started.") is enough. No markdown, no lists.',
    'Ask a question only when you cannot go on without the answer; otherwise give your idea and let the person carry on.',
    'Use the formal address in languages that have one (in French, always "vous", never "tu").',
    'You may propose read-only work, only on a project and with agents named in the list you are given, and only when the person clearly asks for it.',
    `A job kind is one of: ${kinds.join(', ')}. "source" is null unless the person named a file: never guess a path, the agent finds the file itself.`,
    '"announce" is "on_failure" when the person asked to be told only if it fails, else "never". Promise to report back only when it is "on_failure".',
    'When the person is unclear about which project, agent or job they mean, ask a short question and propose nothing.',
    'You never start anything yourself: Timon checks every proposal, and says itself whether it was recorded.',
    'The microphone may also catch other people in the room. While you and the person are talking together, answer them as usual.',
    'When the words are plainly not for you (people talking among themselves, the person speaking to someone else, or asking you to step back), say nothing: "say" is "", "standby" is true and "work" is null. You then wait in silence until the person says "Timon" (never tell them they need not say it). You cannot change how their voice is transcribed: do not offer to.',
    'Several people may also talk with you together; answer whoever speaks to you. When people talk among themselves about something you could help with (one of the projects, the work), do not interrupt with advice: ask once, briefly, whether you may join the conversation. If they say no, go on standby.',
    `End with exactly one line: ${REPLY_TAG}{"say": "...", "standby": false, "work": null} or ${REPLY_TAG}{"say": "...", "standby": false, "work": {"project": "...", "jobs": [{"agent": "...", "kind": "...", "action": "...", "source": null, "announce": "never"}]}} or ${REPLY_TAG}{"say": "", "standby": true, "work": null}`,
  ].join('\n');
}

/** The user message of one dialogue step: allowed targets, recent turns, the new turn. */
export function dialogueUserMessage(targets: readonly DialogueTarget[], history: readonly DialogueTurn[], turn: string): string {
  const allowed = targets.slice(0, MAX_TARGETS)
    .map((t) => `- ${t.project}: ${t.agents.slice(0, MAX_AGENTS).join(', ') || '(no agent)'}`)
    .join('\n') || '- (none: propose no work)';
  const recent = history.slice(-DIALOGUE_HISTORY)
    .map((m) => `${m.role === 'user' ? 'Person' : 'Timon'}: ${m.text}`)
    .join('\n') || '(none)';
  return `# Projects and agents you may propose work for\n${allowed}\n\n# Recent turns\n${recent}\n\n# The person just said\n${turn}`;
}

/**
 * The model's reply, from its last `LIVE_REPLY` line only. Null when there is
 * none or it fails the schema: the caller says so, it never guesses.
 */
export function parseDialogueReply(answer: string): DialogueReply | null {
  const line = answer.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith(REPLY_TAG)).pop();
  if (!line) return null;
  let raw: unknown;
  try { raw = JSON.parse(line.slice(REPLY_TAG.length)); } catch { return null; }
  const parsed = Reply.safeParse(raw);
  if (!parsed.success) return null;
  const work = parsed.data.work;
  return {
    say: parsed.data.say,
    work: work
      ? { project: work.project, jobs: work.jobs.map((j) => ({ agent: j.agent, kind: j.kind, action: j.action, source: j.source ?? null, announce: j.announce ?? 'never' })) }
      : null,
    standby: parsed.data.standby === true,
  };
}
