-- What a page is given to redraw itself, without being written again.

-- The ids of the live sources it shows, a JSON array.
ALTER TABLE widget ADD COLUMN sources TEXT NOT NULL DEFAULT '[]';
-- The figures its agent sends, a JSON object, and when it last did.
ALTER TABLE widget ADD COLUMN figures TEXT;
ALTER TABLE widget ADD COLUMN figures_at INTEGER;

-- The last value of a source a plugin provides. Disabled or removed, the plugin
-- answers nothing any more: the card still says what it last was, and when.
CREATE TABLE reading (
  owner_user_id TEXT NOT NULL,
  source        TEXT NOT NULL,
  title         TEXT NOT NULL,
  value         TEXT NOT NULL,
  read_at       INTEGER NOT NULL,
  PRIMARY KEY (owner_user_id, source)
) WITHOUT ROWID;
