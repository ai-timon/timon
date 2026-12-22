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
/**
 * `standby`: the words were not for Timon; it says nothing and waits for its name.
 * `wait`: the person has not finished (a thought laid out over several
 * sentences); Timon says nothing yet and hears the rest first.
 */
export type DialogueReply = { say: string; work: { project: string; jobs: DialogueJob[] } | null; standby: boolean; wait: boolean };
/** What the turn's context adds: the person's language setting, and whether they have stopped talking. */
export type DialogueTurnContext = { lang?: string; mustAnswer?: boolean };

/** Turns of the thread the model sees, newest last. */
export const DIALOGUE_HISTORY = 12;
/** What a spoken reply may hold; the details stay in writing. */
export const MAX_SAY = 600;
const MAX_TARGETS = 40;
const MAX_AGENTS = 20;

/** A reply longer than this is refused; between it and `MAX_SAY`, it is cut at a sentence end. */
const MAX_SAY_READ = 4_000;

const Reply = z.object({
  say: z.string().trim().max(MAX_SAY_READ),
  standby: z.boolean().optional(),
  wait: z.boolean().optional(),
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
  // Silence only on standby or while waiting for the rest; they never come together. A wait
  // says and proposes nothing; a standby's words or work are dropped (see `parseDialogueReply`).
  .refine((r) => {
    if (r.standby === true) return r.wait !== true;
    if (r.wait === true) return !r.work && r.say.length === 0;
    return r.say.length > 0;
  });

/** A spoken reply over `MAX_SAY`, cut after its last whole sentence that fits (else at a word). */
export function clipSay(say: string): string {
  if (say.length <= MAX_SAY) return say;
  // Never half of a character written with two code units (an emoji, a rare ideogram).
  let head = say.slice(0, MAX_SAY);
  if (/[\uD800-\uDBFF]$/.test(head)) head = head.slice(0, -1);
  // A sentence ends with its mark, then a space, a line break, a closing quote or nothing (full-width marks).
  let end = -1;
  for (const match of head.matchAll(/[.!?\u2026]["'\u201D\u00BB)]*(?=\s|$)|[\u3002\uFF01\uFF1F]/gu)) end = match.index + match[0].length;
  if (end > MAX_SAY / 3) return head.slice(0, end).trim();
  const space = head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head).trim();
}

const REPLY_TAG = 'LIVE_REPLY ';

/** Thrown by a `think` that has no provider able to play the dialogue right now. */
export class DialogueUnavailable extends Error {}

export function dialogueSystemPrompt(kinds: readonly string[]): string {
  return [
    'You are Timon, speaking aloud with the person in a live call while agents work for them. Speak as Timon in the first person, never about Timon.',
    'Answer in the language the person speaks; when their words alone do not show it (a name, a single word), answer in the language of their settings, given with each turn. "say" is read aloud: talk the way a warm, quick colleague talks on the phone, not the way one writes.',
    'Usually one sentence, two at most. Never repeat back what the person just said; a short acknowledgement ("Okay, it\'s started.") is enough. No markdown, no lists.',
    'Ask a question only when you cannot go on without the answer; otherwise give your idea and let the person carry on.',
    'Use the formal address in languages that have one (in French, always the vouvoiement, never the tutoiement).',
    'You may propose read-only work, only on a project and with agents named in the list you are given, and only when their last words ask an agent to do something. A complaint, an opinion, a topic to think about together or a goodbye asks for nothing: "work" is null.',
    `A job kind is one of: ${kinds.join(', ')}. "source" is null unless the person named a file: never guess a path, the agent finds the file itself.`,
    '"announce" is "on_failure" when the person asked to be told only if it fails, else "never". Promise to report back only when it is "on_failure".',
    'When the person is unclear about which project, agent or job they mean, ask a short question and propose nothing.',
    'You never start anything yourself: Timon checks every proposal, and says itself whether it was recorded.',
    'You can only talk and propose that read-only work: never say you will pass a message on, report a problem to someone, change a setting or do anything else.',
    'The transcription often misspells your name ("Simon", "Timo", "Jimon"). Such a name said alone, or opening a phrase spoken to you, is the person calling you, unless someone of that name was mentioned: answer as when called, never about that name.',
    'The microphone may also catch other people in the room. While you and the person are talking together, answer them as usual.',
    'When the words are plainly not for you (people talking among themselves, the person speaking to someone else, or asking you to step back), say nothing: "say" is "", "standby" is true and "work" is null. You then wait in silence until the person says "Timon" (never tell them they need not say it). You cannot change how their voice is transcribed: do not offer to.',
    'A bare "stop" ("Stop.", "Stop, Timon!", with nothing said of what to stop) is never a standby: it pauses, and you ask in one short sentence whether the person wants you to step back or the work under way stopped for good. Only a clear order stops work for good.',
    'Several people may also talk with you together; answer whoever speaks to you. When people talk among themselves about something you could help with (one of the projects, the work), do not interrupt with advice: ask once, briefly, whether you may join the conversation. If they say no, go on standby.',
    'The person may think aloud and lay out an idea over several sentences, with long pauses. When their words plainly stop mid-thought (a sentence cut off, "and", "so", "because", a list just begun, an idea announced but not yet given), say nothing: "say" is "", "wait" is true and "work" is null; you will get the whole of it. Never wait on a complete question, a request or a short reply: a quick exchange stays quick. When the turn says the person has stopped talking, answer: never wait then. An empty "say" always comes with "wait" or "standby" true.',
    `Answer with exactly one line and nothing before it, its fields in this order: ${REPLY_TAG}{"standby": false, "wait": false, "say": "...", "work": null} or ${REPLY_TAG}{"standby": false, "wait": false, "say": "...", "work": {"project": "...", "jobs": [{"agent": "...", "kind": "...", "action": "...", "source": null, "announce": "never"}]}} or ${REPLY_TAG}{"standby": true, "wait": false, "say": "", "work": null} or ${REPLY_TAG}{"standby": false, "wait": true, "say": "", "work": null}`,
  ].join('\n');
}

/** The user message of one dialogue step: allowed targets, recent turns, the new turn. */
export function dialogueUserMessage(targets: readonly DialogueTarget[], history: readonly DialogueTurn[], turn: string, context: DialogueTurnContext = {}): string {
  const allowed = targets.slice(0, MAX_TARGETS)
    .map((t) => `- ${t.project}: ${t.agents.slice(0, MAX_AGENTS).join(', ') || '(no agent)'}`)
    .join('\n') || '- (none: propose no work)';
  const recent = history.slice(-DIALOGUE_HISTORY)
    .map((m) => `${m.role === 'user' ? 'Person' : 'Timon'}: ${m.text}`)
    .join('\n') || '(none)';
  const notes = [
    ...(context.lang ? [`The language of the person's settings: ${context.lang}.`] : []),
    ...(context.mustAnswer ? ['The person has stopped talking: answer now.'] : []),
  ];
  return `# Projects and agents you may propose work for\n${allowed}\n\n# Recent turns\n${recent}\n\n# The person just said\n${turn}${notes.length ? `\n\n# About this turn\n${notes.join('\n')}` : ''}`;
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
  // On standby the words were not for Timon: whatever it added ("Okay.") is never said, nothing proposed.
  if (parsed.data.standby === true) return { say: '', work: null, standby: true, wait: false };
  const work = parsed.data.work;
  return {
    say: clipSay(parsed.data.say),
    work: work
      ? { project: work.project, jobs: work.jobs.map((j) => ({ agent: j.agent, kind: j.kind, action: j.action, source: j.source ?? null, announce: j.announce ?? 'never' })) }
      : null,
    standby: false,
    wait: parsed.data.wait === true,
  };
}

/** The start of a reply Timon says aloud: neither a standby nor a wait, its words begun. */
const SAYING = /(?:^|\n)\s*LIVE_REPLY \{\s*"standby"\s*:\s*false\s*,\s*"wait"\s*:\s*false\s*,\s*"say"\s*:\s*"((?:[^"\\]|\\u[0-9a-fA-F]{4}|\\[^u])*)("?)/;
/** A shorter beginning may be an abbreviation ("M. "): it waits for more words. */
const MIN_EARLY = 12;

/**
 * The first whole sentence of a reply still being written, so that it is said
 * without waiting for the rest; null while there is none, or when the reply
 * says nothing aloud. Only words: the work comes with the whole reply, checked.
 */
export function earlySay(soFar: string): string | null {
  const match = SAYING.exec(soFar);
  if (!match) return null;
  let said: string;
  try { said = JSON.parse(`"${match[1]!}"`) as string; } catch { return null; }
  if (match[2] === '"') return clipSay(said.trim()) || null;
  for (const end of said.matchAll(/[.!?\u2026]["'\u201D\u00BB)]*(?=\s)|[\u3002\uFF01\uFF1F]/gu)) {
    // "M. Martin", an initial, "p. 3": the full stop ends no sentence.
    if (end[0] === '.' && /(?:^|[^\p{L}])(?:\p{L}|mr|mrs|ms|mm|dr|st|etc|cf|vs|ex|no|art)$/iu.test(said.slice(0, end.index))) continue;
    const sentence = said.slice(0, end.index + end[0].length).trim();
    if (sentence.length >= MIN_EARLY && sentence.length <= MAX_SAY) return sentence;
  }
  return null;
}
