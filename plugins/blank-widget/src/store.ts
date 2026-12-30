/**
 * The blank widgets, in the package's own database. Every read and write names
 * the account it is for: another account's widget is one that does not exist.
 */
import { randomUUID } from 'node:crypto';
import type { Context } from './timon.js';

export const MAX_WIDGETS_PER_ACCOUNT = 50;

export type WidgetRow = {
  id: string;
  owner_user_id: string;
  title: string;
  html: string | null;
  author: string | null;
  mission_id: string | null;
  revision: number;
  created_at: number;
  filled_at: number | null;
  /** Ids of the live sources the page shows. */
  sources: string[];
  /** The figures its agent sent, as JSON. */
  figures: string | null;
  figures_at: number | null;
};

/** What a list needs: everything but the HTML, up to 512 KiB a widget, and the figures. */
export type WidgetSummary = Omit<WidgetRow, 'html' | 'figures'>;

const SUMMARY = 'id, owner_user_id, title, author, mission_id, revision, created_at, filled_at, sources, figures_at';

export type Content = { html: string; author: string; missionId: string; sources: readonly string[]; keepFigures: boolean };

/** The last value of a plugin's source. */
export type KeptReading = { title: string; value: ReturnType<typeof JSON.parse>; at: number };

type Raw<T extends { sources: string[] }> = Omit<T, 'sources'> & { sources: string };
const parsed = <T extends { sources: string[] }>(row: Raw<T>): T => ({ ...row, sources: JSON.parse(row.sources) as string[] }) as unknown as T;

export function createStore(sql: Context['sql']) {
  const get = (owner: string, id: string): WidgetRow | undefined => {
    const row = sql.prepare('SELECT * FROM widget WHERE id = ? AND owner_user_id = ?').get(id, owner) as Raw<WidgetRow> | undefined;
    return row && parsed<WidgetRow>(row);
  };

  /** The readings no widget of the account shows any more. */
  const dropUnused = (owner: string): void => {
    sql.prepare(
      `DELETE FROM reading WHERE owner_user_id = ? AND source NOT IN
         (SELECT used.value FROM widget, json_each(widget.sources) AS used WHERE widget.owner_user_id = ?)`,
    ).run(owner, owner);
  };

  return {
    get,
    list: (owner: string): WidgetSummary[] =>
      (sql.prepare(`SELECT ${SUMMARY} FROM widget WHERE owner_user_id = ? ORDER BY created_at, rowid`).all(owner) as Raw<WidgetSummary>[])
        .map((row) => parsed<WidgetSummary>(row)),

    /** `null` when the account already has as many as it may. */
    create(owner: string, title: string): WidgetRow | null {
      return sql.transaction(() => {
        const count = Number(sql.prepare('SELECT COUNT(*) AS n FROM widget WHERE owner_user_id = ?').get(owner)?.n);
        if (count >= MAX_WIDGETS_PER_ACCOUNT) return null;
        const id = randomUUID();
        sql.prepare('INSERT INTO widget (id, owner_user_id, title, created_at) VALUES (?, ?, ?, ?)').run(id, owner, title, Date.now());
        return get(owner, id) ?? null;
      });
    },

    rename: (owner: string, id: string, title: string): boolean =>
      sql.prepare('UPDATE widget SET title = ? WHERE id = ? AND owner_user_id = ?').run(title, id, owner).changes > 0,

    fill(owner: string, id: string, { html, author, missionId, sources, keepFigures }: Content): void {
      sql.transaction(() => {
        sql.prepare(
          `UPDATE widget SET html = ?, author = ?, mission_id = ?, filled_at = ?, sources = ?, revision = revision + 1
             ${keepFigures ? '' : ', figures = NULL, figures_at = NULL'}
           WHERE id = ? AND owner_user_id = ?`,
        ).run(html, author, missionId, Date.now(), JSON.stringify(sources), id, owner);
        dropUnused(owner);
      });
    },

    /** The page stays as it is on screen: its revision does not move. */
    setFigures(owner: string, id: string, figures: string): void {
      sql.prepare('UPDATE widget SET figures = ?, figures_at = ? WHERE id = ? AND owner_user_id = ?').run(figures, Date.now(), id, owner);
    },

    /** Back to blank: any agent of the account may fill it again. */
    empty(owner: string, id: string): boolean {
      return sql.transaction(() => {
        const done = sql.prepare(
          `UPDATE widget SET html = NULL, author = NULL, mission_id = NULL, filled_at = NULL, sources = '[]', figures = NULL, figures_at = NULL,
             revision = revision + 1
           WHERE id = ? AND owner_user_id = ?`,
        ).run(id, owner).changes > 0;
        dropUnused(owner);
        return done;
      });
    },

    remove(owner: string, id: string): boolean {
      return sql.transaction(() => {
        const done = sql.prepare('DELETE FROM widget WHERE id = ? AND owner_user_id = ?').run(id, owner).changes > 0;
        dropUnused(owner);
        return done;
      });
    },

    /** The accounts that show a source. */
    ownersOf: (source: string): string[] =>
      sql.prepare('SELECT DISTINCT owner_user_id FROM widget, json_each(widget.sources) AS used WHERE used.value = ?').all(source)
        .map((row) => String(row.owner_user_id)),

    lastReading(owner: string, source: string): KeptReading | null {
      const row = sql.prepare('SELECT title, value, read_at FROM reading WHERE owner_user_id = ? AND source = ?').get(owner, source);
      return row ? { title: String(row.title), value: JSON.parse(String(row.value)), at: Number(row.read_at) } : null;
    },
    /** Written again only once the kept one is `every` ms older. */
    keepReading(owner: string, source: string, { title, value, at }: KeptReading, every: number): void {
      sql.prepare(
        `INSERT INTO reading (owner_user_id, source, title, value, read_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT DO UPDATE SET title = excluded.title, value = excluded.value, read_at = excluded.read_at
             WHERE excluded.read_at - reading.read_at >= ?`,
      ).run(owner, source, title, JSON.stringify(value), at, every);
    },
    forgetReading: (owner: string, source: string): void => {
      sql.prepare('DELETE FROM reading WHERE owner_user_id = ? AND source = ?').run(owner, source);
    },

    /** An agent renamed keeps its widgets. Returns the accounts whose screen shows one. */
    renameAuthor(before: string, after: string): string[] {
      const owners = sql.prepare('SELECT DISTINCT owner_user_id FROM widget WHERE author = ?').all(before);
      sql.prepare('UPDATE widget SET author = ? WHERE author = ?').run(after, before);
      return owners.map((row) => String(row.owner_user_id));
    },
  };
}

export type Store = ReturnType<typeof createStore>;
