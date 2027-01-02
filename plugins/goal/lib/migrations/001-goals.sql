-- Written by hand, unlike the rest of lib/: a release copies lib/ whole and no
-- other folder of a shipped package.
--
-- Dates are milliseconds since the epoch. Accounts and missions are plain text:
-- this database cannot reference Timon's own tables.

-- One goal per conversation. Clearing it deletes the row.
CREATE TABLE goal (
  mission_id    TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  condition     TEXT NOT NULL,
  state         TEXT NOT NULL CHECK (state IN ('active', 'paused', 'met', 'impossible', 'stalled', 'limit')),
  -- Why it is in that state, as a name the screen translates, and in words.
  reason        TEXT,
  detail        TEXT,
  -- Turns finished since the start. Never goes down, a resume included.
  turns         INTEGER NOT NULL DEFAULT 0,
  -- 0: no limit.
  max_turns     INTEGER NOT NULL CHECK (max_turns >= 0),
  -- Time spent working, pauses left out: `spent_ms`, and what ran since `running_since`.
  spent_ms      INTEGER NOT NULL DEFAULT 0,
  running_since INTEGER,
  -- Last time the daemon was seen working on it: what a crash counts up to.
  seen_at       INTEGER NOT NULL,
  max_ms        INTEGER NOT NULL CHECK (max_ms > 0),
  -- What one resume adds to a limit that was reached.
  step_turns    INTEGER NOT NULL,
  step_ms       INTEGER NOT NULL,
  stalled       INTEGER NOT NULL DEFAULT 0,
  stall_limit   INTEGER NOT NULL CHECK (stall_limit > 0),
  -- Turns in a row that a quota ended.
  dry           INTEGER NOT NULL DEFAULT 0,
  switch_at     INTEGER NOT NULL,
  -- Providers left before their quota ran out, and until when not to leave them again (JSON).
  left_until    TEXT NOT NULL DEFAULT '{}',
  reopens_at    INTEGER,
  waiting       INTEGER NOT NULL DEFAULT 0,
  vague         INTEGER NOT NULL DEFAULT 0,
  -- The last three checks (JSON).
  checks        TEXT NOT NULL DEFAULT '[]',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  CHECK ((state = 'active') = (running_since IS NOT NULL))
);

-- The states of the repository a goal went through: coming back to one is no progress.
CREATE TABLE goal_work (
  mission_id TEXT NOT NULL REFERENCES goal (mission_id) ON DELETE CASCADE,
  work       TEXT NOT NULL,
  PRIMARY KEY (mission_id, work)
) WITHOUT ROWID;
