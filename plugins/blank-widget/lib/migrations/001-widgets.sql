-- Written by hand, unlike the rest of lib/. A release copies lib/ whole and no
-- other folder of a shipped package, so migrations beside it would be missing
-- on every installed Timon and the plugin would not start.
--
-- Dates are milliseconds since the epoch. Account, agent and mission names are
-- plain text: this database cannot reference Timon's own tables.

CREATE TABLE widget (
  id            TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  title         TEXT NOT NULL,
  html          TEXT,
  -- The agent that wrote `html`; the widget is its own until the person empties it.
  author        TEXT,
  mission_id    TEXT,
  -- Counts the changes of `html`, so a screen knows when to load it again.
  revision      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  filled_at     INTEGER,
  CHECK ((html IS NULL) = (author IS NULL)),
  CHECK ((html IS NULL) = (filled_at IS NULL))
);
CREATE INDEX widget_by_owner ON widget (owner_user_id, created_at);
CREATE INDEX widget_by_author ON widget (author);
