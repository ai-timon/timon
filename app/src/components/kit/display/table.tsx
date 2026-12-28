'use client';

import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { ListRow } from './list-row';
import type { Status } from './status-dot';
import { StatusPill } from './status-pill';

export interface TableColumn {
  key: string;
  label: string;
  numeric?: boolean;
  sortable?: boolean;
  /** Secondary text: what helps to place the row without naming it. */
  muted?: boolean;
}

export interface TableRow {
  id: string;
  title: string;
  /** The first column defaults to the title. Grid cells contain plain content. */
  cells: Record<string, ReactNode>;
  status?: { column: string; state: Status; detail?: string };
  subtitle?: string;
  time?: string;
}

export interface TableSort {
  column: string;
  direction: 'ascending' | 'descending';
}

interface Selection {
  selected: readonly string[];
  onSelectionChange: (ids: string[]) => void;
  /** Supply the kit Checkbox here. */
  checkbox: (props: { checked: boolean; 'aria-label': string; tabIndex: number; onChange: () => void }) => ReactNode;
}

export type TableProps = Omit<ComponentProps<'table'>, 'children' | 'onSelect'> & {
  label: string;
  columns: readonly TableColumn[];
  rows: readonly TableRow[];
  sort?: TableSort;
  /** The caller sorts the rows, including when a page comes from a server. */
  onSort?: (sort: TableSort) => void;
} & ({ variant?: 'read' } | ({ variant: 'grid' | 'selectable' } & Selection));

/** The name of a row's box is hidden: the gap before it would only shift the box. */
const BARE_BOX = '[&_label]:gap-0';

function PhoneRow({ row, columns, selected, striped, checkbox }: {
  row: TableRow; columns: readonly TableColumn[]; selected: boolean; striped: boolean; checkbox?: ReactNode;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li>
      <div className={cn('flex items-center rounded-kit-item', selected ? 'bg-kit-surface-4' : striped && 'bg-kit-table-stripe')}>
        {checkbox && <span className={cn('flex shrink-0 ps-3', BARE_BOX)}>{checkbox}</span>}
        <ListRow title={row.title} subtitle={row.subtitle} time={row.time} variant={selected ? 'selected' : 'default'}
          status={row.status && <StatusPill surface={striped ? 'card' : 'island'} state={row.status.state} detail={row.status.detail} />}
          aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} />
      </div>
      <dl id={id} hidden={!open} className="p-3 text-kit-small text-kit-foreground-2">
        {columns.map((column, i) => column.key !== row.status?.column && (i > 0 || row.cells[column.key] != null) && (
          <div className="flex justify-between gap-3" key={column.key}>
            <dt>{column.label}</dt>
            <dd className="min-w-0 text-end tabular-nums [overflow-wrap:anywhere]">{row.cells[column.key] ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export function Table({ label, columns, rows, sort, onSort, className, ...props }: TableProps): ReactElement {
  const grid = props.variant === 'grid';
  const selection = props.variant === 'grid' || props.variant === 'selectable' ? props : undefined;
  const [position, setPosition] = useState({ row: 1, col: 0 });
  const body = useRef<HTMLTableSectionElement>(null);
  const [previous, setPrevious] = useState(rows);
  // Keep a departing row only for its last frame sequence. It must leave the
  // keyboard order and the accessibility tree as soon as the data changes.
  const visible = rows.map((row, index) => ({ row, index }));
  if (previous !== rows) {
    const ids = new Set(rows.map(row => row.id));
    previous.forEach((row, index) => {
      if (!ids.has(row.id)) visible.splice(index, 0, { row, index: -1 });
    });
  }
  useLayoutEffect(() => {
    if (previous === rows) return;
    const departing = body.current?.querySelector('tr[inert]');
    const animations = departing?.getAnimations?.() ?? [];
    if (!animations.length) {
      setPrevious(rows);
      return;
    }
    let active = true;
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (active) setPrevious(rows);
    });
    return () => { active = false; };
  }, [previous, rows]);
  const lastColumn = columns.length - (selection ? 0 : 1);
  const toggle = (id: string): void => {
    if (!selection) return;
    const { selected, onSelectionChange } = selection;
    onSelectionChange(selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]);
  };
  const check = (row: TableRow, phone = false): ReactNode => selection?.checkbox({
    'aria-label': t('kitDisplay.select', { title: row.title }),
    checked: selection.selected.includes(row.id),
    tabIndex: grid && !phone ? -1 : 0,
    onChange: () => toggle(row.id),
  });
  const everySelected = !!selection && rows.length > 0 && rows.every(row => selection.selected.includes(row.id));
  const checkAll = selection?.checkbox({
    'aria-label': t('kitDisplay.selectAll'),
    checked: everySelected,
    tabIndex: grid ? -1 : 0,
    onChange: () => selection.onSelectionChange(everySelected ? [] : rows.map(row => row.id)),
  });
  const cell = (row: number, col: number) => grid ? {
    tabIndex: Math.min(position.row, rows.length) === row && Math.min(position.col, lastColumn) === col ? 0 : -1,
    onFocus: () => setPosition({ row, col }),
  } : {};

  function navigate(event: KeyboardEvent<HTMLTableElement>): void {
    props.onKeyDown?.(event);
    if (!grid || event.defaultPrevented || !(event.target instanceof HTMLElement)) return;
    const target = event.target.closest<HTMLTableCellElement>('td, th');
    if (!target || target.closest('table') !== event.currentTarget) return;
    const activeRows = Array.from(event.currentTarget.rows).filter(entry => !entry.hasAttribute('inert'));
    const row = activeRows.indexOf(target.closest('tr')!);
    const col = target.cellIndex;
    const item = rows[row - 1];
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      selection?.onSelectionChange(rows.map(entry => entry.id));
    } else if (event.key === ' ' && item) {
      event.preventDefault();
      toggle(item.id);
    } else if (row === 0 && target === event.target && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      target.querySelector<HTMLElement>('button, input')?.click();
    } else {
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [row, col - 1], ArrowRight: [row, col + 1], ArrowDown: [row + 1, col], ArrowUp: [row - 1, col],
        Home: [row, 0], End: [row, lastColumn],
      };
      const next = moves[event.key];
      if (!next) return;
      event.preventDefault();
      activeRows[next[0]]?.cells[next[1]]?.focus();
    }
  }

  return (
    <>
      <table {...tableAttributes(props)} role={grid ? 'grid' : undefined} aria-label={label} aria-multiselectable={grid || undefined}
        onKeyDown={navigate} className={cn('hidden w-full border-separate border-spacing-0 text-start text-kit-ui font-normal text-kit-foreground-2 sm:table', className)}>
        <thead>
          <tr className="h-9 whitespace-nowrap text-kit-small text-kit-muted-foreground">
            {selection && <th scope="col" {...cell(0, 0)} className={cn('w-11 px-3', BARE_BOX, KIT_FOCUS_INSET)}>{checkAll}</th>}
            {columns.map((column, i) => {
              const direction = sort?.column === column.key ? sort.direction : undefined;
              const Icon = direction === 'ascending' ? ChevronUp : ChevronDown;
              return (
                <th scope="col" key={column.key} {...cell(0, i + Number(!!selection))} aria-sort={direction}
                  className={cn('px-3 font-semibold', column.numeric ? 'text-end' : 'text-start', direction && 'text-kit-foreground', KIT_FOCUS_INSET)}>
                  {column.sortable && onSort ? (
                    <button type="button" tabIndex={grid ? -1 : 0}
                      className={cn('inline-flex min-h-6 items-center gap-1 rounded-kit-inline [--kit-fill:transparent] kit-coarse:min-h-kit-touch-target', KIT_FILL, KIT_FOCUS_INSET)}
                      onClick={() => onSort({ column: column.key, direction: direction === 'ascending' ? 'descending' : 'ascending' })}>
                      {column.label}{direction && <Icon aria-hidden="true" className="size-kit-icon-size-sm" />}
                    </button>
                  ) : column.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody ref={body}>
          {visible.map(({ row, index }) => {
            const selected = selection?.selected.includes(row.id);
            const striped = index % 2 === 1;
            const leaving = index === -1;
            return (
              <tr key={row.id} inert={leaving} aria-selected={selected} className={cn(
                'h-kit-row-height whitespace-nowrap',
                leaving ? 'motion-safe:animate-out motion-safe:fade-out motion-safe:duration-kit-fast'
                  : 'motion-safe:animate-in motion-safe:slide-in-from-top-1 motion-safe:[animation-duration:var(--kit-duration-base)]',
                '[&>td:first-child]:rounded-s-kit-item [&>td:last-child]:rounded-e-kit-item',
                selected ? '[--kit-fill:var(--kit-surface-4)]' : striped ? '[--kit-fill:var(--kit-table-stripe)]' : '[--kit-fill:var(--kit-surface-0)]',
                KIT_FILL, '[&>td]:bg-inherit',
              )}>
                {selection && <td {...cell(index + 1, 0)} className={cn('px-3', BARE_BOX, KIT_FOCUS_INSET)}>{check(row)}</td>}
                {columns.map((column, i) => (
                  <td key={column.key} {...cell(index + 1, i + Number(!!selection))}
                    className={cn('px-3', i === 0 && 'font-medium text-kit-foreground', column.muted && 'text-kit-muted-foreground', column.numeric && 'text-end tabular-nums', KIT_FOCUS_INSET)}>
                    {row.status?.column === column.key
                      ? <StatusPill state={row.status.state} detail={row.status.detail} surface={striped ? 'card' : 'island'} />
                      : row.cells[column.key] ?? (i === 0 ? row.title : '—')}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="space-y-0.5 sm:hidden" aria-label={label}>
        {rows.map((row, index) => <PhoneRow key={row.id} row={row} columns={columns} striped={index % 2 === 1} checkbox={check(row, true)} selected={!!selection?.selected.includes(row.id)} />)}
      </ul>
    </>
  );
}

function tableAttributes({ variant, ...props }: Omit<TableProps, 'label' | 'columns' | 'rows'> & Partial<Selection>): ComponentProps<'table'> {
  const { selected, onSelectionChange, checkbox, ...attributes } = props;
  return attributes;
}
