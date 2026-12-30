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
};

/** What a list needs: everything but the HTML, up to 512 KiB a widget. */
export type WidgetSummary = Omit<WidgetRow, 'html'>;

const SUMMARY = 'id, owner_user_id, title, author, mission_id, revision, created_at, filled_at';

export type Content = { html: string; author: string; missionId: string };

export function createStore(sql: Context['sql']) {
  const get = (owner: string, id: string): WidgetRow | undefined =>
    sql.prepare('SELECT * FROM widget WHERE id = ? AND owner_user_id = ?').get(id, owner) as WidgetRow | undefined;

  return {
    get,
    list: (owner: string): WidgetSummary[] =>
      sql.prepare(`SELECT ${SUMMARY} FROM widget WHERE owner_user_id = ? ORDER BY created_at, rowid`).all(owner) as WidgetSummary[],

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

    fill(owner: string, id: string, { html, author, missionId }: Content): void {
      sql.prepare(
        `UPDATE widget SET html = ?, author = ?, mission_id = ?, filled_at = ?, revision = revision + 1
         WHERE id = ? AND owner_user_id = ?`,
      ).run(html, author, missionId, Date.now(), id, owner);
    },

    /** Back to blank: any agent of the account may fill it again. */
    empty: (owner: string, id: string): boolean =>
      sql.prepare(
        `UPDATE widget SET html = NULL, author = NULL, mission_id = NULL, filled_at = NULL, revision = revision + 1
         WHERE id = ? AND owner_user_id = ?`,
      ).run(id, owner).changes > 0,

    remove: (owner: string, id: string): boolean =>
      sql.prepare('DELETE FROM widget WHERE id = ? AND owner_user_id = ?').run(id, owner).changes > 0,

    /** An agent renamed keeps its widgets. Returns the accounts whose screen shows one. */
    renameAuthor(before: string, after: string): string[] {
      const owners = sql.prepare('SELECT DISTINCT owner_user_id FROM widget WHERE author = ?').all(before);
      sql.prepare('UPDATE widget SET author = ? WHERE author = ?').run(after, before);
      return owners.map((row) => String(row.owner_user_id));
    },
  };
}

export type Store = ReturnType<typeof createStore>;
