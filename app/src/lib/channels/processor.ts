import { loadChannelConfig, requireEnv } from './config';
import { spawnMission, getMission, sendMissionTurn, type MissionDetails } from '../orchestrator';
import { decideTurn } from './conversation';
import { getBotUsername, sendMessage } from './telegram-api';
import { dispatchReply } from './replyDispatcher';
import { channelStore, type ChannelStore } from './store';
import { answeredTurn } from './turn-answer';
import { errorText } from './error-text';
import type { InboundMessage } from './types';

function channelToken(channel: string): string | undefined {
  const cfg = loadChannelConfig(channel);
  if (!cfg) throw new Error('channel unavailable');
  return cfg.api_token_env ? requireEnv(cfg.api_token_env) : undefined;
}
const spawnForChannel: typeof spawnMission = input => spawnMission({ ...input, apiToken: channelToken(input.sourceChannel!) });

/** What `processInbox` needs from the outside; replaced in tests. */
export type InboxDeps = {
  spawn: typeof spawnMission;
  send: (missionId: string, input: string, channel: string) => Promise<'sent' | 'gone'>;
  get: (missionId: string, channel: string) => Promise<MissionDetails | null>;
  say: (channel: string, chatId: number, text: string) => Promise<void>;
  botName: (channel: string) => Promise<string | undefined>;
  now: () => number;
  config: typeof loadChannelConfig;
};

const sendForChannel: InboxDeps['send'] = (id, input, channel) => sendMissionTurn(id, input, channelToken(channel));
const sayForChannel: InboxDeps['say'] = async (channel, chatId, text) => {
  const cfg = loadChannelConfig(channel);
  if (cfg?.type === 'telegram') await sendMessage(requireEnv(cfg.bot_token_env), chatId, text);
};
const botNames = new Map<string, string | undefined>();
const botNameForChannel: InboxDeps['botName'] = async channel => {
  if (botNames.has(channel)) return botNames.get(channel);
  const cfg = loadChannelConfig(channel);
  if (cfg?.type !== 'telegram') return;
  // Not cached on failure: `/new@bot` is then accepted as ours until the next try succeeds.
  const name = await getBotUsername(requireEnv(cfg.bot_token_env)).catch(() => undefined);
  if (name) botNames.set(channel, name);
  return name;
};
const defaults = (): InboxDeps => ({ spawn: spawnForChannel, send: sendForChannel, get: (id, channel) => getMission(id, channelToken(channel)),
  say: sayForChannel, botName: botNameForChannel, now: Date.now, config: loadChannelConfig });

export const NEW_CONVERSATION_NOTICE = 'New conversation started. Your next message opens a fresh mission.';

export async function processInbox(store: ChannelStore = channelStore(), spawn = spawnForChannel, overrides: Partial<InboxDeps> = {}): Promise<boolean> {
  const row = store.claimInbox();
  if (!row) return false;
  const deps = { ...defaults(), spawn, ...overrides };
  try {
    const inbound = JSON.parse(row.payload) as InboundMessage;
    const chatId = (inbound.replyContext as { chat_id?: unknown } | null)?.chat_id;
    const cfg = deps.config(row.channel);
    // One mission per Telegram chat; other channels keep one mission per message.
    const chat = cfg?.type === 'telegram' && typeof chatId === 'number' ? chatId : undefined;
    let text = inbound.text;
    if (chat !== undefined && cfg?.type === 'telegram') {
      const now = deps.now();
      // Inactivity ends when the message arrives, however long it then waits for a turn to end.
      const decision = decideTurn({ text, agent: row.agent, conversation: store.conversation(row.channel, chat), now: row.created_at,
        idleMinutes: cfg.conversation_idle_minutes, botName: await deps.botName(row.channel) });
      if (decision.kind === 'reset') {
        store.clearConversation(row.channel, chat);
        if (!decision.rest) {
          store.completeInboxCommand(row);
          // Best effort: the conversation is already reset, a lost notice is not worth a retry.
          await deps.say(row.channel, chat, NEW_CONVERSATION_NOTICE).catch((err: unknown) => console.error(`[channels] receipt ${row.id} notice failed: ${errorText(err)}`));
          return true;
        }
        text = decision.rest;
      } else if (decision.kind === 'continue') {
        const mission = await deps.get(decision.missionId, row.channel);
        // Written into a running turn (a wake, the previous message), this one may get no answer of its own.
        if (mission?.turn_active || store.earlierInChat(row, chat)) { store.deferInbox(row); return true; }
        const baseline = mission ? Math.max(0, ...mission.events.map(event => event.id)) : 0;
        if (mission && await deps.send(decision.missionId, text, row.channel) === 'sent') {
          store.completeInboxContinued(row, decision.missionId, baseline, text);
          store.setConversation(row.channel, chat, decision.missionId, row.agent, now);
          return true;
        }
        store.clearConversation(row.channel, chat); // the mission is gone: start over below
      }
    }
    const missionId = await deps.spawn({ agent: row.agent, mission: text, sourceChannel: row.channel,
      idempotencyKey: `channel:${row.id}`, sourceMeta: { channel_receipt_id: row.id, raw: inbound.raw } });
    store.completeInbox(row, missionId);
    if (chat !== undefined) store.setConversation(row.channel, chat, missionId, row.agent, deps.now());
  } catch (err) {
    store.failInbox(row);
    console.error(`[channels] receipt ${row.id} spawn failed; retry scheduled: ${errorText(err)}`);
  }
  return true;
}

/** Use the first finished turn; a conversation need not exit to answer its sender. */
export function completedReply(mission: MissionDetails, afterEvent = 0, input: string | null = null, now = Date.now()): string | undefined {
  // A conversation mission answers several messages: only the turn of the one just sent counts.
  const turn = answeredTurn(mission, afterEvent, input, now);
  if (!turn) return;
  const { events, result, cancelled } = turn;
  const text = turnText(events, result);
  if (text) return cancelled ? `${text}\n\n${STOPPED_NOTICE}` : text;
  return cancelled || result?.is_error || ['failed', 'terminated', 'cancelled'].includes(mission.status)
    ? '(mission failed or stopped — no text output)' : '(turn completed — no text output)';
}

const STOPPED_NOTICE = '(the turn was stopped before it finished)';

function turnText(events: MissionDetails['events'], result: { result?: unknown } | null): string | undefined {
  if (typeof result?.result === 'string' && result.result.trim()) return result.result.trim();
  // The last assistant message is the response, earlier messages may describe tool work.
  for (const event of [...events].reverse()) {
    if (event.type !== 'assistant') continue;
    const payload = event.payload as { text?: unknown; message?: { content?: unknown } } | null;
    const content = payload?.message?.content;
    const text = Array.isArray(content) ? content.filter(block => block?.type === 'text' && typeof block.text === 'string').map(block => block.text).join('\n')
      : typeof content === 'string' ? content : typeof payload?.text === 'string' ? payload.text : '';
    if (text.trim()) return text.trim();
  }
}

/** Poll durable mission state, including results emitted while the worker was offline. */
const getForChannel = (id: string, channel: string) => getMission(id, channelToken(channel));

export async function processReply(store: ChannelStore = channelStore(), get = getForChannel, send = dispatchReply): Promise<boolean> {
  const row = store.claimReply();
  if (!row) return false;
  try {
    let text = row.text;
    if (text === null) {
      const mission = await get(row.mission_id, row.channel);
      if (!mission) throw new Error('mission unavailable');
      const output = completedReply(mission, row.after_event, row.input);
      if (output === undefined) { store.deferReply(row, false); return true; }
      text = output;
      store.saveReplyText(row, text);
    }
    await send({ channelName: row.channel, replyContext: JSON.parse(row.context), text, missionId: row.mission_id,
      startPart: row.part, onPart: next => store.saveReplyPart(row, next) });
    store.completeReply(row.mission_id, row.lease);
  } catch (err) {
    store.deferReply(row, true);
    console.error(`[channels] reply ${row.mission_id} failed; retry scheduled: ${errorText(err)}`);
  }
  return true;
}
