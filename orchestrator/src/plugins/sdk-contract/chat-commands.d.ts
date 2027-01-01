// Generated from packages/sdk/src/contract/chat-commands.ts by packages/sdk/scripts/gen-daemon-contract.mjs: do not edit.
/** `ctx.chatCommands` (API 45): slash commands a plugin answers in the chat. */
export type PluginChatCommandCall = {
    /**
     * The conversation the command was typed in. For the first message of a new
     * one, the id the mission will have: it does not exist yet, and never will
     * when the command answers `done` or the launch fails. `mission_started` says
     * it began.
     */
    readonly missionId: string;
    /** The agent of that conversation. */
    readonly agent: string;
    /** What follows the command, trimmed. Empty when nothing does. */
    readonly args: string;
    /** The command opens a conversation: nothing was said in it before. */
    readonly newConversation: boolean;
    /** The language the person reads Timon in, to answer in it: `fr`, `pt-BR`. `en` when it is not known. */
    readonly locale: string;
    /** Aborted after 30 seconds, and when the plugin unloads. */
    readonly signal: AbortSignal;
};
export type PluginChatCommandResult = 
/**
 * The command is over: the agent receives nothing, and files attached to the
 * message are dropped. `message` is shown to the person, up to 1000 characters.
 */
{
    kind: 'done';
    message?: string;
}
/**
 * The agent receives a turn in place of what was typed. `text` is what the
 * conversation shows as the person's message, up to 20000 characters;
 * `instructions` is added before it, folded in the conversation, up to 50000.
 * Neither is read as a command again.
 */
 | {
    kind: 'send';
    text: string;
    instructions?: string;
};
export type PluginChatCommandDefinition = {
    /**
     * Lowercase letters, digits and `-`, 1 to 40, starting with a letter: `goal`
     * answers `/goal`. A skill of the person with the same name comes first;
     * `/<plugin id>:<name>` always reaches the command.
     */
    name: string;
    /** One line, up to 200 characters, shown in the `/` menu. */
    description: string;
    /** What to type after the command, up to 100 characters: `<condition> | clear`. */
    argumentHint?: string;
    /**
     * Called when a person sends the command, in their request: `ctx.user()` is
     * that person, and the other facades act with their rights. Typed by an agent, a
     * page, a channel or a script, the message stays ordinary text and this is not
     * called.
     *
     * An agent that could not take the turn yet gets the message again later, and
     * the command runs again with it: doing the same thing twice must be harmless.
     * A throw stops the message; its text goes to the daemon's log and to nobody
     * else.
     */
    run(call: PluginChatCommandCall): PluginChatCommandResult | Promise<PluginChatCommandResult>;
};
export type PluginChatCommandHandle = {
    /** Withdraws the command. Done by itself when the plugin unloads. */
    dispose(): void;
};
export type PluginChatCommands = {
    /** At most 16 per plugin. Throws on an invalid definition or a name another plugin answers. */
    register(definition: PluginChatCommandDefinition): PluginChatCommandHandle;
};
