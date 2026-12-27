-- Written by hand, unlike the rest of lib/. A release copies lib/ whole and no
-- other folder of a shipped package, so migrations beside it would be missing
-- on every installed Timon and the plugin would not start.
--
-- Dates are milliseconds since the epoch. Account, mission and task ids are
-- plain text: this database cannot reference Timon's own tables.

CREATE TABLE workstream (
  id                   TEXT PRIMARY KEY,
  owner_user_id        TEXT NOT NULL,
  project              TEXT,
  title                TEXT NOT NULL,
  done_when            TEXT NOT NULL,
  state                TEXT NOT NULL DEFAULT 'queued'
                       CHECK (state IN ('queued', 'active', 'delivered', 'dropped')),
  rank                 INTEGER NOT NULL DEFAULT 0,
  next_action          TEXT,
  waiting_on           TEXT,
  pilot_agent          TEXT,
  last_mission_id      TEXT,
  delivery_proposed_at INTEGER,
  delivery_note        TEXT,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL,
  closed_at            INTEGER,
  CHECK ((closed_at IS NOT NULL) = (state IN ('delivered', 'dropped'))),
  CHECK ((delivery_proposed_at IS NULL) = (delivery_note IS NULL))
);
CREATE INDEX workstream_by_owner ON workstream (owner_user_id, state, rank);

CREATE TABLE milestone (
  id            TEXT PRIMARY KEY,
  workstream_id TEXT NOT NULL REFERENCES workstream (id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  weight        INTEGER NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 3),
  position      INTEGER NOT NULL DEFAULT 0,
  validated_at  INTEGER,
  proof         TEXT,
  -- A validated milestone always says what proves it.
  CHECK ((validated_at IS NULL) = (proof IS NULL))
);
CREATE INDEX milestone_by_workstream ON milestone (workstream_id, position);

-- One piece of work may serve several workstreams, once each: a series often
-- covers more than one goal.
CREATE TABLE link (
  id            TEXT PRIMARY KEY,
  workstream_id TEXT NOT NULL REFERENCES workstream (id) ON DELETE CASCADE,
  milestone_id  TEXT REFERENCES milestone (id) ON DELETE SET NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('task', 'mission', 'series', 'todo', 'pull_request')),
  ref           TEXT NOT NULL,
  label         TEXT,
  created_at    INTEGER NOT NULL,
  UNIQUE (workstream_id, kind, ref)
);
CREATE INDEX link_by_ref ON link (kind, ref);
CREATE INDEX link_by_milestone ON link (milestone_id);
