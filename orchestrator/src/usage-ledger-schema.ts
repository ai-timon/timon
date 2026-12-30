/**
 * Schema of `usage_ledger`: what each turn reported of its tokens, copied out
 * of its event as it is written.
 *
 * `events` cannot answer "how many tokens per day". Its `result` rows are one
 * in two hundred, no index leads to them, and one built at boot would read the
 * whole table first (33 s on a 21 GB home). Retention also deletes them, which
 * would make yesterday's total shrink. `missions.tokens_in/out` hold the last
 * turn only. So a trigger copies the few numbers of a turn here, where nothing
 * but the deletion of the mission takes them away; `usage-ledger.ts` copies the
 * older ones and does the sums.
 *
 * The columns are the raw facts, not a turn's own tokens: a cumulative counter
 * needs the previous result of its session to be read (`project-usage.ts`).
 */

/** The facts of one `result` or `backend_switch` event. `payload` must be valid JSON. */
export const USAGE_COLUMNS = ['tin', 'tout', 'tread', 'tmake', 'usage', 'scope', 'backend', 'previous_backend'] as const;

export function usageFactsSql(payload: string): string {
  const read = (path: string): string => `json_extract(${payload}, '${path}')`;
  return [
    read('$.usage.input_tokens'), read('$.usage.output_tokens'),
    read('$.usage.cache_read_input_tokens'), read('$.usage.cache_creation_input_tokens'),
    `json_type(${payload}, '$.usage')`, read('$.usage_scope'), read('$.backend'), read('$.previous_backend'),
  ].join(', ');
}

/** The events a total is made of: a turn's end, and the change of backend that attributes the next ones. */
export const USAGE_EVENT_TYPES_SQL = `('result', 'backend_switch')`;

const COLUMNS = `event_id, mission_id, type, timestamp, ${USAGE_COLUMNS.join(', ')}`;

/** Copies the matching events of `from`. `OR IGNORE`: the trigger and the backfill may meet on a row. */
export function copyUsageSql(from: string, where: string): string {
  return `INSERT OR IGNORE INTO usage_ledger (${COLUMNS})
    SELECT id, mission_id, type, timestamp, ${usageFactsSql('payload')} FROM ${from}
     WHERE ${where} AND type IN ${USAGE_EVENT_TYPES_SQL} AND json_valid(payload)`;
}

export const USAGE_LEDGER_SCHEMA = `
CREATE TABLE IF NOT EXISTS usage_ledger (
  event_id INTEGER PRIMARY KEY,
  mission_id TEXT NOT NULL,
  type TEXT NOT NULL,
  timestamp INTEGER NOT NULL,
  tin, tout, tread, tmake,
  usage TEXT, scope, backend, previous_backend
);
CREATE INDEX IF NOT EXISTS idx_usage_ledger_mission ON usage_ledger(mission_id, event_id);
CREATE INDEX IF NOT EXISTS idx_usage_ledger_time ON usage_ledger(timestamp, mission_id);
-- One row: how far the events written before this table were copied. \`upto\` NULL: not started.
CREATE TABLE IF NOT EXISTS usage_ledger_backfill (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cursor INTEGER NOT NULL DEFAULT 0,
  upto INTEGER
);
INSERT OR IGNORE INTO usage_ledger_backfill (id) VALUES (1);
-- \`json_valid\`: a payload that does not parse must not fail the insert of its event.
CREATE TRIGGER IF NOT EXISTS usage_ledger_on_event AFTER INSERT ON events
WHEN new.type IN ${USAGE_EVENT_TYPES_SQL} AND json_valid(new.payload) BEGIN
  INSERT OR IGNORE INTO usage_ledger (${COLUMNS})
  VALUES (new.id, new.mission_id, new.type, new.timestamp, ${usageFactsSql('new.payload')});
END;
`;
