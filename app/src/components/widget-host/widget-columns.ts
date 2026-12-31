/**
 * The columns of a "Column" widget (`column-widget.ts`). Pure: each gesture is
 * a function of the layout, like those of `widget-layout.ts`.
 *
 * The list is kept on the card's own placement, and is not the last word: a
 * zone that holds widgets is a column whether the list names it or not. A
 * version that does not know the field writes the row without it, and nothing
 * a person had placed goes missing afterwards.
 */
import { t } from '@/lib/i18n';
import { columnOfZone, columnZoneOf, MAX_COLUMNS } from './column-widget';
import { pourZone, type WidgetColumn, type WidgetLayout } from './widget-layout';

export type CardColumns = { columns: readonly WidgetColumn[]; /** The one shown. */ front: string };

const FIRST = '1';

export function columnsOf(layout: readonly WidgetLayout[], widget: string): CardColumns {
  const entry = layout.find((w) => w.id === widget);
  const columns = [...entry?.columns ?? []];
  const listed = new Set(columns.map((c) => c.id));
  const found = layout.flatMap((w) => {
    const at = w.removed ? null : columnOfZone(w.rail);
    return at?.widget === widget && !listed.has(at.column) ? [at.column] : [];
  });
  columns.push(...[...new Set(found)].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((id) => ({ id })));
  if (columns.length === 0) columns.push({ id: FIRST });
  const front = columns.find((c) => c.id === entry?.column) ?? columns[0]!;
  return { columns, front: front.id };
}

/** What a column is called: the name it was given, or its rank. */
export function columnTitle(columns: readonly WidgetColumn[], id: string): string {
  const at = columns.findIndex((c) => c.id === id);
  return columns[at]?.name ?? t('widgets.column.numbered', { n: at + 1 });
}

function write(layout: WidgetLayout[], widget: string, { columns, front }: CardColumns): WidgetLayout[] {
  return layout.map((w) => (w.id === widget ? { ...w, columns: [...columns], column: front } : w));
}

/** Replaces a Column's tabs from a proposal, keeping the cards of any closed tab. */
export function setColumnTabs(layout: WidgetLayout[], widget: string, tabs: readonly WidgetColumn[], active?: string): WidgetLayout[] {
  const before = columnsOf(layout, widget);
  const first = tabs[0];
  if (!first) return layout;
  const ids = new Set(tabs.map((tab) => tab.id));
  const next = before.columns.reduce((row, tab) => ids.has(tab.id) ? row
    : pourZone(row, columnZoneOf(widget, tab.id), columnZoneOf(widget, first.id)), layout);
  const columns = tabs.map((tab) => {
    const name = columnName(tab.name ?? '');
    return { id: tab.id, ...(name ? { name } : {}) };
  });
  return write(next, widget, { columns, front: active ?? (ids.has(before.front) ? before.front : first.id) });
}

export function showColumn(layout: WidgetLayout[], widget: string, column: string): WidgetLayout[] {
  const { columns, front } = columnsOf(layout, widget);
  return column === front || !columns.some((c) => c.id === column) ? layout : write(layout, widget, { columns, front: column });
}

/** One more column, at the end, and shown. */
export function addColumn(layout: WidgetLayout[], widget: string): WidgetLayout[] {
  const { columns } = columnsOf(layout, widget);
  if (columns.length >= MAX_COLUMNS) return layout;
  // Never an id a widget taken out still names: put back, it must not land in a column that is not the one it left.
  const used = new Set([...columns.map((c) => c.id), ...layout.flatMap((w) => {
    const at = columnOfZone(w.rail);
    return at?.widget === widget ? [at.column] : [];
  })]);
  let n = 1;
  while (used.has(String(n))) n += 1;
  return write(layout, widget, { columns: [...columns, { id: String(n) }], front: String(n) });
}

/** An empty name gives the column its number back. */
export function renameColumn(layout: WidgetLayout[], widget: string, column: string, name: string): WidgetLayout[] {
  const { columns, front } = columnsOf(layout, widget);
  const clean = columnName(name);
  return write(layout, widget, {
    columns: columns.map((c) => (c.id !== column ? c : { id: c.id, ...(clean ? { name: clean } : {}) })), front,
  });
}

const MAX_NAME = 40;
export const columnName = (raw: string): string => raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);

/** Its widgets join the column beside it, stacks kept: closing a column takes none of them away. The last one stays. */
export function removeColumn(layout: WidgetLayout[], widget: string, column: string): WidgetLayout[] {
  const { columns, front } = columnsOf(layout, widget);
  const at = columns.findIndex((c) => c.id === column);
  if (at < 0 || columns.length < 2) return layout;
  const heir = columns[at === 0 ? 1 : at - 1]!.id;
  const poured = pourZone(layout, columnZoneOf(widget, column), columnZoneOf(widget, heir));
  return write(poured, widget, { columns: columns.filter((c) => c.id !== column), front: front === column ? heir : front });
}
