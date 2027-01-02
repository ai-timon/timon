/**
 * Slash commands of the chat answered by a plugin (`ctx.chatCommands`, API 45).
 *
 * A skill (`slash.ts`) rewrites a message with a text written in advance; a
 * command runs the plugin's code, which either ends there or says what the agent
 * receives. Same gesture for the person, same moment: when the message is SENT.
 *
 * Only a person runs one. An agent's `mission_send`, a page that speaks for its
 * owner, a channel or a script writes text, and that text stays text: a command
 * starts work in someone's name, so it takes that someone.
 *
 * Nothing here knows a backend: the command is answered before any of them is
 * asked, so it works the same on all of them.
 */
import { isCompareMission } from './compare-missions.js';
import { dbApi } from './db.js';
import { runPluginRequest, type PluginRequestIdentity } from './plugins/als.js';
import { callIntegration } from './plugins/integration-primitives.js';
import type {
  PluginChatCommandDefinition, PluginChatCommandHandle, PluginChatCommandResult,
} from './plugins/sdk-contract/chat-commands.js';
import { MAX_INSTRUCTIONS_CHARS, composePrompt } from './prompt-presentation.js';
import { redactText } from './secrets/redact.js';
import { resolveSkill } from './skill-registry.js';
import type { SlashExpansion } from './slash.js';
import { userAllows } from './users/permissions.js';

export const MAX_COMMANDS_PER_PLUGIN = 16;
const MAX_TEXT_CHARS = 20_000;
const MAX_MESSAGE_CHARS = 1_000;
const RUN_TIMEOUT_MS = 30_000;
const NAME_RE = /^[a-z][a-z0-9-]{0,39}$/;

export type ChatCommandInfo = {
  /** What to type after `/`. */
  name: string;
  /** The form no skill can hide: `<plugin>:<name>`. */
  id: string;
  plugin: string;
  description: string;
  argumentHint: string | null;
};

type Command = ChatCommandInfo & {
  signal: AbortSignal;
  run: PluginChatCommandDefinition['run'];
};

/** What the chat is told of a command that ran. */
export type ChatCommandReceipt = { name: string; plugin: string; message: string | null };

export type ChatCommandOutcome =
  | { kind: 'done'; receipt: ChatCommandReceipt }
  | { kind: 'send'; slash: SlashExpansion };

/** The command broke, or took too long: the message goes nowhere. Names the command, never what the plugin threw. */
export class ChatCommandError extends Error {
  constructor(readonly command: string) {
    super(`/${command} did not answer: the message was not sent`);
    this.name = 'ChatCommandError';
  }
}

const commands = new Map<string, Command>();

function line(value: unknown, field: string, max: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(text)) {
    throw new Error(`Chat command: \`${field}\` must be one line of 1 to ${max} characters`);
  }
  return text;
}

export function registerChatCommand(pluginId: string, definition: PluginChatCommandDefinition): PluginChatCommandHandle {
  const { name, run } = definition;
  if (typeof name !== 'string' || !NAME_RE.test(name)) {
    throw new Error('Chat command: `name` must be 1 to 40 lowercase letters, digits or dashes, starting with a letter');
  }
  if (typeof run !== 'function') throw new Error('Chat command: `run` must be a function');
  const description = line(definition.description, 'description', 200);
  const argumentHint = definition.argumentHint === undefined ? null : line(definition.argumentHint, 'argumentHint', 100);
  const taken = commands.get(name);
  if (taken) throw new Error(`Chat command: /${name} is already answered by the plugin \`${taken.plugin}\``);
  if ([...commands.values()].filter((command) => command.plugin === pluginId).length >= MAX_COMMANDS_PER_PLUGIN) {
    throw new Error(`Chat command: a plugin answers at most ${MAX_COMMANDS_PER_PLUGIN} commands`);
  }
  const unload = new AbortController();
  const command: Command = {
    name, id: `${pluginId}:${name}`, plugin: pluginId, description, argumentHint,
    signal: unload.signal, run: (call) => run.call(definition, call),
  };
  commands.set(name, command);
  return {
    dispose() {
      unload.abort(new Error('the plugin was unloaded'));
      if (commands.get(name) === command) commands.delete(name);
    },
  };
}

function mayUse(command: Command, userId: string): boolean {
  const user = dbApi.getUserById(userId);
  return user?.status === 'active' && userAllows(user, dbApi.listPermissionsForUser(user.id), `plugin:${command.plugin}`);
}

/** The commands `userId` may type, for the `/` menu. */
export function listChatCommands(userId: string): ChatCommandInfo[] {
  return [...commands.values()]
    .filter((command) => mayUse(command, userId))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, id, plugin, description, argumentHint }) => ({ name, id, plugin, description, argumentHint }));
}

/** The command a message names, if any. A skill of the same name is the person's own file: it wins over the short form. */
function commandOf(message: unknown, cwd: string | undefined): { command: Command; args: string } | null {
  const match = typeof message === 'string' ? /^\/(\S+)\s*([\s\S]*)$/.exec(message) : null;
  if (!match) return null;
  const typed = match[1]!.toLowerCase();
  const args = match[2]!.trim();
  const colon = typed.lastIndexOf(':');
  const command = commands.get(typed.slice(colon + 1));
  if (!command) return null;
  if (colon >= 0) return command.id === typed ? { command, args } : null;
  return resolveSkill(match[1]!, { cwd }) ? null : { command, args };
}

function checked(result: PluginChatCommandResult | undefined, command: Command): ChatCommandOutcome {
  if (result?.kind === 'done') {
    const { message } = result;
    if (message !== undefined && (typeof message !== 'string' || message.length > MAX_MESSAGE_CHARS)) {
      throw new Error(`\`message\` must be a string of at most ${MAX_MESSAGE_CHARS} characters`);
    }
    return { kind: 'done', receipt: { name: command.name, plugin: command.plugin, message: redactText(message?.trim() ?? '') || null } };
  }
  if (result?.kind !== 'send') throw new Error('a command answers `done` or `send`');
  const { text, instructions } = result;
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT_CHARS) {
    throw new Error(`\`text\` must be a non-empty string of at most ${MAX_TEXT_CHARS} characters`);
  }
  if (instructions !== undefined && (typeof instructions !== 'string' || instructions.length > MAX_INSTRUCTIONS_CHARS)) {
    throw new Error(`\`instructions\` must be a string of at most ${MAX_INSTRUCTIONS_CHARS} characters`);
  }
  const composed = composePrompt([
    // The same folded section as a skill's procedure, under the command's name.
    ...(instructions?.trim()
      ? [{ kind: 'instruction' as const, label: 'commandInvoked', labelVars: { id: command.name }, text: `${instructions.trim()}\n\n---\n\n` }]
      : []),
    { kind: 'text' as const, text },
  ]);
  return { kind: 'send', slash: { expanded: composed.text, skill: null, presentation: composed.presentation } };
}

/**
 * Did the person write this text? A page an agent made says it did not (`commands:
 * false`), and the request of a voice call (`voiceContext`) is worded by its model.
 */
export function writtenByPerson(body: { commands?: unknown; voiceContext?: unknown }): boolean {
  return body.commands !== false && !body.voiceContext;
}

/**
 * Runs the command `message` names, in the name of the person who sent it. `null`
 * when it names none, or when nobody who may use the plugin is behind it: the
 * message then follows its ordinary path, skills included.
 */
export async function runChatCommand(
  message: unknown,
  caller: PluginRequestIdentity | undefined,
  conversation: { missionId: string; agent: string; newConversation: boolean; cwd?: string },
): Promise<ChatCommandOutcome | null> {
  if (!caller?.person || !caller.user) return null;
  const found = commandOf(message, conversation.cwd);
  if (!found || !mayUse(found.command, caller.user.id)) return null;
  // A compared mission only answers: no command may start work in it, such as a goal that sends it back to work.
  const target = dbApi.getMission(conversation.missionId);
  if (target && isCompareMission(target)) return null;
  const { command, args } = found;
  const { missionId, agent, newConversation } = conversation;
  // What `run` leaves behind inherits this identity: once the call is settled, nobody waits for it any more.
  let settled = false;
  const identity: PluginRequestIdentity = {
    ...caller,
    answerStarted: () => settled || caller.answerStarted?.() === true,
  };
  const settle = (): void => { settled = true; delete identity.session; };
  try {
    const result = await runPluginRequest(identity, () => callIntegration(
      (signal) => {
        // Before the plugin's own listeners, which may run in this identity.
        signal.addEventListener('abort', settle, { once: true });
        return command.run(Object.freeze({ missionId, agent, args, newConversation, locale: caller.locale ?? 'en', signal }));
      },
      { timeoutMs: RUN_TIMEOUT_MS, signals: [command.signal] },
    )).finally(settle);
    return checked(result, command);
  } catch (error) {
    // The person is told that it failed, never this text: a plugin's error may quote a key or an address.
    console.warn(`[chat-commands] /${command.name} (${command.plugin}): ${redactText(error instanceof Error ? error.message : 'failed').slice(0, 300)}`);
    throw new ChatCommandError(command.name);
  }
}
