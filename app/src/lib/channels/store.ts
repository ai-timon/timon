import Database from 'better-sqlite3';
import { chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { TIMON_HOME, MISSION_MAP_PATH } from '../paths';
import type { InboundMessage } from './types';

export class ChannelQueueFull extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export type Receipt = { id: string; channel: string; payload: string; agent: string; mission_id: string | null; attempts: number; lease: string | null; created_at: number };
export type Reply = { mission_id: string; channel: string; context: string; text: string | null; part: number; after_event: number; input: string | null; attempts: number; lease: string | null };
const retryDelay = (attempts: number) => Math.min(300_000, 1000 * 2 ** Math.min(attempts, 8));

/** A separate WAL database shared by app and workers, opened only at runtime. */
export class ChannelStore {
  readonly db: Database.Database;
  constructor(path: string, legacyPath?: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path);
    chmodSync(path, 0o600);
    this.db.pragma('busy_timeout = 5000');
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS inbox (
        id TEXT PRIMARY KEY, channel TEXT NOT NULL, external_id TEXT NOT NULL,
        payload TEXT NOT NULL, agent TEXT NOT NULL, mission_id TEXT,
        attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0,
        lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
        UNIQUE(channel, external_id)
      );
      CREATE TABLE IF NOT EXISTS replies (
        mission_id TEXT PRIMARY KEY, channel TEXT NOT NULL, context TEXT NOT NULL,
        text TEXT, part INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0,
        attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0,
        lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS queued_replies (
        id INTEGER PRIMARY KEY AUTOINCREMENT, mission_id TEXT NOT NULL, channel TEXT NOT NULL,
        context TEXT NOT NULL, after_event INTEGER NOT NULL, input TEXT
      );
      CREATE INDEX IF NOT EXISTS queued_replies_mission ON queued_replies(mission_id);
      CREATE TABLE IF NOT EXISTS cursors (channel TEXT PRIMARY KEY, offset INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS conversations (
        channel TEXT NOT NULL, chat_id TEXT NOT NULL, mission_id TEXT NOT NULL, agent TEXT NOT NULL,
        last_at INTEGER NOT NULL, PRIMARY KEY(channel, chat_id)
      );
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT);
      CREATE INDEX IF NOT EXISTS inbox_received ON inbox(channel,created_at);
      CREATE INDEX IF NOT EXISTS inbox_due ON inbox(next_at) WHERE mission_id IS NULL;
      CREATE INDEX IF NOT EXISTS replies_due ON replies(next_at) WHERE delivered=0;
    `);
    // Databases created before a mission could carry several turns. In a transaction: the app and the worker open the file together.
    this.db.transaction(() => {
      const columns = (this.db.pragma('table_info(replies)') as { name: string }[]).map(column => column.name);
      if (!columns.includes('after_event')) this.db.exec('ALTER TABLE replies ADD COLUMN after_event INTEGER NOT NULL DEFAULT 0');
      if (!columns.includes('input')) this.db.exec('ALTER TABLE replies ADD COLUMN input TEXT');
    }).immediate();
    if (legacyPath && existsSync(legacyPath)) this.db.transaction(() => {
      if (this.db.prepare("SELECT 1 FROM metadata WHERE key='legacy-imported'").get()) return;
      const entries = JSON.parse(readFileSync(legacyPath, 'utf8')) as Record<string, { channel: string; replyContext: unknown }>;
      for (const [missionId, entry] of Object.entries(entries)) this.addReply(missionId, entry.channel, entry.replyContext);
      this.db.prepare("INSERT INTO metadata VALUES ('legacy-imported','1')").run();
    }).immediate();
  }
  accept(inbound: InboundMessage, agent: string, externalId: string, now = Date.now()): Receipt {
    return this.db.transaction(() => {
      const existing = this.db.prepare('SELECT * FROM inbox WHERE channel=? AND external_id=?').get(inbound.channel, externalId) as Receipt | undefined;
      if (existing) return existing;
      const count = this.db.prepare('SELECT COUNT(*) AS n FROM inbox WHERE mission_id IS NULL').get() as { n: number };
      if (count.n >= 10_000) throw new ChannelQueueFull(503, 'channel inbox full');
      const recent = this.db.prepare('SELECT COUNT(*) AS n FROM inbox WHERE channel=? AND created_at>?').get(inbound.channel, now - 60_000) as { n: number };
      if (recent.n >= 30) throw new ChannelQueueFull(429, 'channel rate limited');
      const id = randomUUID();
      this.db.prepare('INSERT INTO inbox(id,channel,external_id,payload,agent,created_at) VALUES (?,?,?,?,?,?)').run(id, inbound.channel, externalId, JSON.stringify(inbound), agent, now);
      return this.db.prepare('SELECT * FROM inbox WHERE id=?').get(id) as Receipt;
    }).immediate();
  }
  claimInbox(now = Date.now()): Receipt | undefined {
    return this.db.transaction(() => {
      const row = this.db.prepare('SELECT * FROM inbox WHERE mission_id IS NULL AND next_at<=? AND lease_until<=? ORDER BY created_at LIMIT 1').get(now, now) as Receipt | undefined;
      if (!row) return;
      const lease = randomUUID();
      this.db.prepare('UPDATE inbox SET lease=?,lease_until=? WHERE id=?').run(lease, now + 120_000, row.id);
      return { ...row, lease };
    }).immediate();
  }
  completeInbox(row: Receipt, missionId: string): void {
    this.db.transaction(() => {
      const changed = this.db.prepare('UPDATE inbox SET mission_id=?,lease=NULL,lease_until=0 WHERE id=? AND lease=?').run(missionId, row.id, row.lease);
      if (!changed.changes) return;
      const inbound = JSON.parse(row.payload) as InboundMessage;
      this.addReply(missionId, row.channel, inbound.replyContext);
    }).immediate();
  }
  /** A message that was a command (`/new`): handled, no mission behind it. */
  completeInboxCommand(row: Receipt): void {
    this.db.prepare("UPDATE inbox SET mission_id='command',lease=NULL,lease_until=0 WHERE id=? AND lease=?").run(row.id, row.lease);
  }
  /** The message went into an open mission as `input`: its answer is expected after `afterEvent`. */
  completeInboxContinued(row: Receipt, missionId: string, afterEvent: number, input: string | null = null): void {
    this.db.transaction(() => {
      const changed = this.db.prepare('UPDATE inbox SET mission_id=?,lease=NULL,lease_until=0 WHERE id=? AND lease=?').run(missionId, row.id, row.lease);
      if (!changed.changes) return;
      this.rearmReply(missionId, row.channel, (JSON.parse(row.payload) as InboundMessage).replyContext, afterEvent, input);
    }).immediate();
  }
  /** Is an older message of this chat still to be sent? One that keeps failing no longer holds back the others. */
  earlierInChat(row: Receipt, chatId: number): boolean {
    return this.db.prepare(`SELECT 1 FROM inbox WHERE channel=? AND mission_id IS NULL AND attempts<3
      AND json_extract(payload,'$.replyContext.chat_id')=?
      AND (created_at,rowid)<(SELECT created_at,rowid FROM inbox WHERE id=?) LIMIT 1`).get(row.channel, chatId, row.id) !== undefined;
  }
  conversation(channel: string, chatId: number): { mission_id: string; agent: string; last_at: number } | undefined {
    return this.db.prepare('SELECT mission_id,agent,last_at FROM conversations WHERE channel=? AND chat_id=?').get(channel, String(chatId)) as { mission_id: string; agent: string; last_at: number } | undefined;
  }
  setConversation(channel: string, chatId: number, missionId: string, agent: string, now = Date.now()): void {
    this.db.prepare('INSERT INTO conversations VALUES (?,?,?,?,?) ON CONFLICT(channel,chat_id) DO UPDATE SET mission_id=excluded.mission_id,agent=excluded.agent,last_at=excluded.last_at')
      .run(channel, String(chatId), missionId, agent, now);
  }
  clearConversation(channel: string, chatId: number): void {
    this.db.prepare('DELETE FROM conversations WHERE channel=? AND chat_id=?').run(channel, String(chatId));
  }
  /**
   * Expect one more answer from a mission that already answered. While a reply
   * is still pending, the new one queues behind it (`completeReply`).
   */
  rearmReply(missionId: string, channel: string, context: unknown, afterEvent: number, input: string | null = null): void {
    this.db.transaction(() => {
      const values = [missionId, channel, JSON.stringify(context), afterEvent, input] as const;
      const pending = this.db.prepare('SELECT 1 FROM replies WHERE mission_id=? AND delivered=0').get(missionId);
      if (pending) this.db.prepare('INSERT INTO queued_replies(mission_id,channel,context,after_event,input) VALUES (?,?,?,?,?)').run(...values);
      else this.armReply(...values);
    }).immediate();
  }
  private armReply(missionId: string, channel: string, context: string, afterEvent: number, input: string | null): void {
    this.db.prepare(`INSERT INTO replies(mission_id,channel,context,after_event,input) VALUES (?,?,?,?,?)
      ON CONFLICT(mission_id) DO UPDATE SET delivered=0,text=NULL,part=0,attempts=0,next_at=0,lease=NULL,lease_until=0,
        channel=excluded.channel,context=excluded.context,after_event=excluded.after_event,input=excluded.input`)
      .run(missionId, channel, context, afterEvent, input);
  }
  /** Asked again shortly, without counting as a failure. */
  deferInbox(row: Receipt, now = Date.now()): void {
    this.db.prepare('UPDATE inbox SET next_at=?,lease=NULL,lease_until=0 WHERE id=? AND lease=?').run(now + 2000, row.id, row.lease);
  }
  failInbox(row: Receipt, now = Date.now()): void {
    this.db.prepare('UPDATE inbox SET attempts=attempts+1,next_at=?,lease=NULL,lease_until=0 WHERE id=? AND lease=?').run(now + retryDelay(row.attempts), row.id, row.lease);
  }
  addReply(missionId: string, channel: string, context: unknown): void {
    this.db.prepare('INSERT OR IGNORE INTO replies(mission_id,channel,context) VALUES (?,?,?)').run(missionId, channel, JSON.stringify(context));
  }
  getReply(missionId: string): Reply | undefined {
    return this.db.prepare('SELECT * FROM replies WHERE mission_id=? AND delivered=0').get(missionId) as Reply | undefined;
  }
  claimReply(now = Date.now()): Reply | undefined {
    return this.db.transaction(() => {
      const row = this.db.prepare('SELECT * FROM replies WHERE delivered=0 AND next_at<=? AND lease_until<=? ORDER BY next_at, rowid LIMIT 1').get(now, now) as Reply | undefined;
      if (!row) return;
      const lease = randomUUID();
      this.db.prepare('UPDATE replies SET lease=?,lease_until=? WHERE mission_id=?').run(lease, now + 120_000, row.mission_id);
      return { ...row, lease };
    }).immediate();
  }
  saveReplyText(row: Reply, text: string): void {
    this.db.prepare('UPDATE replies SET text=? WHERE mission_id=? AND lease=?').run(text, row.mission_id, row.lease);
  }
  saveReplyPart(row: Reply, part: number): void {
    this.db.prepare('UPDATE replies SET part=?,lease_until=? WHERE mission_id=? AND lease=?').run(part, Date.now() + 120_000, row.mission_id, row.lease);
  }
  deferReply(row: Reply, failed: boolean, now = Date.now()): void {
    this.db.prepare('UPDATE replies SET attempts=attempts+?,next_at=?,lease=NULL,lease_until=0 WHERE mission_id=? AND lease=?')
      .run(failed ? 1 : 0, now + (failed ? retryDelay(row.attempts) : 5000), row.mission_id, row.lease);
  }
  /** Delivered: the next reply queued for this mission takes its place, in the same transaction. */
  completeReply(missionId: string, lease?: string | null): void {
    this.db.transaction(() => {
      const done = lease
        ? this.db.prepare('UPDATE replies SET delivered=1,lease=NULL,lease_until=0 WHERE mission_id=? AND lease=?').run(missionId, lease)
        : this.db.prepare('UPDATE replies SET delivered=1 WHERE mission_id=?').run(missionId);
      if (!done.changes) return;
      const next = this.db.prepare('DELETE FROM queued_replies WHERE id=(SELECT MIN(id) FROM queued_replies WHERE mission_id=?) RETURNING *')
        .get(missionId) as { channel: string; context: string; after_event: number; input: string | null } | undefined;
      if (next) this.armReply(missionId, next.channel, next.context, next.after_event, next.input);
    }).immediate();
  }
  cursor(channel: string): number {
    return (this.db.prepare('SELECT offset FROM cursors WHERE channel=?').get(channel) as { offset: number } | undefined)?.offset ?? 0;
  }
  setCursor(channel: string, offset: number): void {
    this.db.prepare('INSERT INTO cursors VALUES (?,?) ON CONFLICT(channel) DO UPDATE SET offset=MAX(offset,excluded.offset)').run(channel, offset);
  }
  close(): void { this.db.close(); }
}
let singleton: ChannelStore | undefined;
export function channelStore(): ChannelStore {
  return singleton ??= new ChannelStore(join(TIMON_HOME, 'channels.db'), MISSION_MAP_PATH);
}
