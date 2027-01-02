/**
 * Title of a wake mission: what the messages that woke the agent are about.
 * Without one, the lists show the start of the digest, the same technical
 * sentence for every wake ("You have 1 message(s) waiting in your inbox").
 *
 * The words come from the messages alone (a task's title, a recap's title, the
 * first line of a request), so the title is in the language of the work. Used
 * when the mission the wake sits under has no title to lend
 * (`mission-title-delegated.ts`).
 */
import type { AgentMessageRow } from './db.js';

/** A list row, not a summary: same bound as a generated title. */
const MAX_TITLE_CHARS = 80;

type WakeMessage = Pick<AgentMessageRow, 'from_agent' | 'from_mission' | 'payload'>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** First line that says something, without the marks a message may open on (heading, quote, list, bold). */
function firstLine(raw: string): string {
  for (const line of raw.split(/\r?\n/)) {
    const clean = line.replace(/^[\s#>*_`-]+/, '').replace(/[*_`]+$/, '').replace(/\s+/g, ' ').trim();
    if (clean) return clean;
  }
  return '';
}

/** What one message is about, empty when it does not say. */
function subjectOf(message: WakeMessage, missionName: (missionId: string) => string | null): string {
  let parsed: unknown;
  try { parsed = JSON.parse(message.payload); } catch { return firstLine(message.payload); }
  // A request made of a bare number or a quoted word is still its own text.
  if (!parsed || typeof parsed !== 'object') return firstLine(message.payload);
  const payload = parsed as Record<string, unknown>;
  return firstLine(text(payload.task_title)) || firstLine(text(payload.title))
    || firstLine(missionName(text(payload.mission_id) || message.from_mission) ?? '');
}

/**
 * `<subject>`, or `<subject> (+n)` when other messages came with it. A batch
 * that says nothing readable is named after its sender, by `senderName`.
 */
export function wakeTitle(
  batch: readonly WakeMessage[],
  names: { mission: (missionId: string) => string | null; sender: (agent: string) => string },
): string | null {
  const [first] = batch;
  if (!first) return null;
  const subjects = batch.map((message) => subjectOf(message, names.mission)).filter(Boolean);
  const subject = subjects[0] ?? `Message from ${names.sender(first.from_agent)}`;
  const others = batch.length > 1 ? ` (+${batch.length - 1})` : '';
  const room = MAX_TITLE_CHARS - others.length;
  const head = subject.length > room ? `${subject.slice(0, room - 1).trimEnd()}…` : subject;
  return `${head}${others}`;
}
