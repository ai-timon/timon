/**
 * The slash commands plugins answer in the chat (`GET /api/chat/commands`), and
 * what the daemon says of one that ran. The daemon alone decides that a message
 * is a command: nothing here recognises one, the page only lists them and shows
 * the answer.
 */
import type { SkillItem } from '@/components/chat/chat-types';
import { hasKey, t } from '@/lib/i18n';

export type ChatCommand = { name: string; id: string; plugin: string; description: string; argumentHint: string | null };

/** A command of a package shipped with Timon reads in the person's language; another plugin's, as its author wrote it. */
function words(command: ChatCommand, field: 'description' | 'hint', written: string | null): string | null {
  const key = `pluginsPage.packages.${command.plugin}.commands.${command.name}.${field}`;
  return hasKey(key) ? t(key) : written;
}

/** The commands as rows of the `/` menu. A skill of the same name keeps the short form, so the row types the full one. */
export function commandRows(commands: readonly ChatCommand[], skills: readonly SkillItem[]): SkillItem[] {
  const taken = new Set(skills.filter((skill) => !skill.shadowed).map((skill) => skill.id.toLowerCase()));
  return commands.map((command) => {
    const hint = words(command, 'hint', command.argumentHint);
    return {
      id: taken.has(command.name) ? command.id : command.name,
      description: words(command, 'description', command.description) ?? command.description,
      source: 'plugin' as const,
      format: 'plugin-cmd' as const,
      ...(hint ? { argument_hint: hint } : {}),
    };
  });
}

/** The command a send, a steer or a launch ended on, without a turn of the agent; `null` for any other answer. */
export function commandReceipt(body: unknown): { name: string; message: string | null } | null {
  const command = (body as { command?: unknown } | null)?.command as { name?: unknown; message?: unknown } | undefined;
  if (typeof command?.name !== 'string') return null;
  return { name: command.name, message: typeof command.message === 'string' && command.message ? command.message : null };
}

/** What the person reads of a command that ran. */
export function receiptText({ name, message }: { name: string; message: string | null }): string {
  return message ? `/${name} · ${message}` : t('chatPage.commandDone', { name });
}

/** The command broke: nothing was sent, and the text goes back to the person. */
export function isCommandFailure(body: unknown): boolean {
  return (body as { code?: unknown } | null)?.code === 'chat_command_failed';
}
