/**
 * The slash commands plugins answer in the chat (`GET /api/chat/commands`), and
 * what the daemon says of one that ran. The daemon alone decides that a message
 * is a command: nothing here recognises one, the page only lists them and shows
 * the answer.
 */
import type { SkillItem } from '@/components/chat/chat-types';

export type ChatCommand = { name: string; id: string; plugin: string; description: string; argumentHint: string | null };

/** The commands as rows of the `/` menu. A skill of the same name keeps the short form, so the row types the full one. */
export function commandRows(commands: readonly ChatCommand[], skills: readonly SkillItem[]): SkillItem[] {
  const taken = new Set(skills.filter((skill) => !skill.shadowed).map((skill) => skill.id.toLowerCase()));
  return commands.map(({ name, id, description, argumentHint }) => ({
    id: taken.has(name) ? id : name,
    description,
    source: 'plugin' as const,
    format: 'plugin-cmd' as const,
    ...(argumentHint ? { argument_hint: argumentHint } : {}),
  }));
}

/** The command a send, a steer or a launch ended on, without a turn of the agent; `null` for any other answer. */
export function commandReceipt(body: unknown): { name: string; message: string | null } | null {
  const command = (body as { command?: unknown } | null)?.command as { name?: unknown; message?: unknown } | undefined;
  if (typeof command?.name !== 'string') return null;
  return { name: command.name, message: typeof command.message === 'string' && command.message ? command.message : null };
}

/** The command broke: nothing was sent, and the text goes back to the person. */
export function isCommandFailure(body: unknown): boolean {
  return (body as { code?: unknown } | null)?.code === 'chat_command_failed';
}
