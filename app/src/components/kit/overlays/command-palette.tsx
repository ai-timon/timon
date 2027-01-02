'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { Kbd } from '../display/kbd';
import { Skeleton } from '../display/skeleton';
import { Layer, SLIDE, usePhone, type LayerProps } from './dialog-layer';
import { SheetHandle } from './sheet-handle';

const LIMIT = 5;
const SETTLE_MS = 300;
const groups = ['agents', 'conversations', 'actions', 'pages'] as const;
type Group = typeof groups[number];
type Section = Group | 'recent';

export interface Command {
  id: string;
  label: string;
  detail?: string;
  icon?: ReactNode;
  shortcut?: ReactNode;
  run: () => void;
}

export interface CommandResult extends Command {
  group: Group;
  recent?: boolean;
  waiting?: boolean;
  expert?: boolean;
  actions?: Command[];
}

export interface CommandPaletteProps extends Omit<LayerProps, 'results'> {
  results: CommandResult[];
  loading?: boolean;
  /** In place of the two grey rows shown while conversations load. */
  skeleton?: ReactNode;
  expert?: boolean;
  /** What the field already holds when the palette opens. */
  defaultQuery?: string;
  onSwitchToExpert?: () => void;
  onQueryChange?: (query: string) => void;
  shortcut?: boolean;
  /** What the field asks for, when the results are of one kind only. */
  placeholder?: string;
  /** What to try when nothing matches. */
  emptyHint?: string;
}

type Row = Command & { group?: Group; actions?: Command[]; more?: boolean };

/** Case and accents do not count: a phone's keyboard makes them slow to type. */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}+/gu, '').toLocaleLowerCase();

function match(label: string, query: string) {
  const folded = fold(label);
  const index = folded.indexOf(query);
  // Folding may change the length of a few scripts: the place found is then not the label's.
  if (!query || index < 0 || folded.length !== label.length) return label;
  return <>{label.slice(0, index)}<strong className="font-[650] text-kit-foreground">{label.slice(index, index + query.length)}</strong>{label.slice(index + query.length)}</>;
}

const ROW = 'flex h-12 shrink-0 items-center gap-3 rounded-kit-card px-3 sm:h-10 kit-coarse:min-h-kit-touch-target';

export function CommandPalette({ results, loading, skeleton, expert, defaultQuery = '', onSwitchToExpert, onQueryChange, shortcut = true,
  placeholder = t('kitOverlays.searchHint'), emptyHint = t('kitOverlays.emptyHint'), className, open, onOpenChange, inline, ...props }: CommandPaletteProps) {
  const id = useId();
  const phone = usePhone();
  const [query, setQuery] = useState(defaultQuery);
  const [expanded, setExpanded] = useState<Section[]>([]);
  const [index, setIndex] = useState(0);
  const [parent, setParent] = useState<Row>();
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [distance, setDistance] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const needle = fold(query.trim());
  const labels = {
    recent: t('kitOverlays.recent'), agents: t('kitOverlays.agents'), conversations: t('kitOverlays.conversations'),
    actions: t('kitOverlays.actions'), pages: t('kitOverlays.pages'),
  };
  function search(value: string) {
    setQuery(value);
    setExpanded([]);
    setParent(undefined);
    setIndex(0);
    onQueryChange?.(value);
  }
  useEffect(() => {
    if (!shortcut || inline) return;
    function keyboard(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.isComposing && !e.defaultPrevented) {
        e.preventDefault();
        onOpenChange(!open);
      }
    }
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  }, [shortcut, inline, open, onOpenChange]);
  useEffect(() => {
    if (!open || !loading) { setPending(false); return; }
    const timer = setTimeout(() => setPending(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [open, loading]);
  useEffect(() => {
    if (!open) {
      setQuery(defaultQuery);
      setParent(undefined);
      setIndex(0);
      setExpanded([]);
      setAnnouncement('');
    }
  }, [open, defaultQuery]);

  const matches = results.filter(row => needle
    ? [row.label, row.detail].some(text => text && fold(text).includes(needle))
    : row.recent || row.waiting);
  const visible = matches.filter(row => expert || !row.expert);
  if (!expert && onSwitchToExpert && matches.length > visible.length) {
    visible.push({ id: id + '-switch', label: t('kitOverlays.expert'), group: 'actions', run: onSwitchToExpert });
  }
  // Nothing typed: one list, what was open last and what waits. A group title for each row would say less than the row.
  const lists: { key: Section; title: string; rows: Row[] }[] = parent
    ? [{ key: 'actions', title: parent.label, rows: parent.actions ?? [] }]
    : [...(needle ? [] : [{ key: 'recent' as const, title: labels.recent, rows: visible }]),
      ...groups.map(group => ({ key: group, title: labels[group], rows: needle ? visible.filter(row => row.group === group) : [] }))];
  const options: Row[] = [];
  const sections = lists.map(({ key, title, rows }) => {
    const offset = options.length;
    const clipped = expanded.includes(key) ? [...rows] : rows.slice(0, LIMIT);
    if (rows.length > clipped.length) {
      clipped.push({ id: id + key, more: true, label: t('kitOverlays.seeAll', { count: rows.length }), run: () => setExpanded([...expanded, key]) });
    }
    options.push(...clipped);
    return { key, title, offset, rows: clipped };
  });
  const active = Math.max(0, Math.min(index, options.length - 1));
  const selected = options[active];
  const count = parent?.actions?.length ?? visible.length;
  useEffect(() => {
    setAnnouncement('');
    if (!open || loading || !count) return;
    const timer = setTimeout(() => setAnnouncement(t('kitOverlays.results', { count })), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [open, count, loading, query, parent]);
  useEffect(() => {
    if (!inline) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active, selected?.id, open, inline]);

  function launch(row: Row) {
    if (!row.more) onOpenChange(false);
    row.run();
  }
  return (
    <Layer {...props} inline={inline} open={open} onOpenChange={onOpenChange} initialFocus="input" aria-labelledby={id + '-title'}
      placement="items-end justify-center sm:items-start sm:px-4 sm:pt-[calc(15*var(--timon-vvh,100dvh)/100)]"
      size={cn('w-full sm:max-h-[80%] sm:w-kit-palette-width', !inline && 'max-sm:h-[calc(100%-44px)]')}
      animation={phone ? cn(SLIDE, 'motion-safe:slide-in-from-bottom motion-safe:slide-out-to-bottom') : 'animate-in fade-in duration-kit-fast motion-safe:zoom-in-[.98]'}
      style={{ ...props.style, translate: distance ? '0 ' + distance + 'px' : undefined }}
      className={cn('gap-1 overflow-hidden rounded-t-kit-sheet px-2 pb-[calc(.75rem+env(safe-area-inset-bottom))] sm:rounded-kit-dialog sm:p-2', className)}>
      <SheetHandle onDrag={setDistance} onClose={() => onOpenChange(false)} className="sm:hidden" />
      <div className="flex shrink-0 items-center gap-3 max-sm:order-last max-sm:h-kit-touch-target max-sm:rounded-kit-control max-sm:bg-kit-surface-sunken max-sm:pl-3 max-sm:pr-1 sm:h-12 sm:pl-4 sm:pr-3">
        <Search aria-hidden="true" className="size-kit-icon-size shrink-0 text-kit-muted-foreground" />
        <label id={id + '-title'} htmlFor={id} className="sr-only">{t('kitOverlays.search')}</label>
        {/* The field is the dialog itself: it always holds the focus, so the caret is enough to say it. */}
        <input id={id} type="text" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={id + '-list'}
          aria-activedescendant={selected ? id + '-' + active : undefined} value={query} placeholder={placeholder}
          autoComplete="off" enterKeyHint="go"
          className="h-full min-w-0 flex-1 bg-transparent text-kit-title font-normal text-kit-foreground caret-kit-primary placeholder:text-kit-faint-foreground focus-visible:outline-none kit-coarse:text-base"
          onChange={event => search(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape' && (query || parent)) {
              event.preventDefault();
              if (parent) { setParent(undefined); setIndex(0); } else search('');
            } else if (event.key === 'Tab' && (parent || selected?.actions?.length)) {
              event.preventDefault();
              setParent(parent ? undefined : selected);
              setIndex(0);
            } else if (selected && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              // On a phone the list grows upwards from the field.
              const forward = (event.key === 'ArrowDown') !== phone;
              setIndex((active + (forward ? 1 : -1) + options.length) % options.length);
            } else if (selected && event.key === 'Enter') {
              event.preventDefault();
              launch(selected);
            }
          }} />
        <Kbd aria-hidden="true" className="bg-kit-surface-4">{t('kitOverlays.escape')}</Kbd>
        <Button variant="ghost" className="sm:hidden" onClick={() => onOpenChange(false)}>{t('kitOverlays.cancel')}</Button>
      </div>
      <div ref={list} role="listbox" aria-labelledby={id + '-title'} id={id + '-list'} className="flex min-h-0 flex-col overflow-y-auto overscroll-contain max-sm:flex-1 max-sm:flex-col-reverse">
        {sections.map(({ key, title, rows, offset }) => {
          const waiting = !parent && key === 'conversations' && pending && loading;
          if (!rows.length && !waiting) return null;
          return (
            <div key={key} role="group" aria-labelledby={id + key} className="shrink-0">
              <div id={id + key} className="px-3 pb-1 pt-2.5 text-kit-small font-semibold text-kit-muted-foreground">{title}</div>
              <div role="presentation" className="flex flex-col max-sm:flex-col-reverse">
                {rows.map((row, i) => {
                  const current = offset + i === active;
                  const key = row.shortcut ?? (current && !row.more ? <Kbd>{t('kitOverlays.enter')}</Kbd> : null);
                  return (
                    <div key={row.id} role="option" id={id + '-' + (offset + i)} aria-selected={current}
                      className={cn(ROW, 'cursor-pointer text-kit-foreground-2 aria-selected:bg-kit-surface-4 aria-selected:text-kit-foreground')}
                      onPointerMove={() => setIndex(offset + i)} onMouseDown={e => e.preventDefault()} onClick={() => launch(row)}>
                      {row.icon && <span aria-hidden="true" className="flex shrink-0 [&>svg]:size-kit-icon-size">{row.icon}</span>}
                      <span className="min-w-0 flex-1 truncate">
                        {match(row.label, needle)}
                        {row.detail && <span className="text-kit-small text-kit-muted-foreground"> · {match(row.detail, needle)}</span>}
                      </span>
                      {key && <span aria-hidden="true" className="shrink-0">{key}</span>}
                    </div>
                  );
                })}
                {waiting && <div aria-busy="true" aria-label={t('kitOverlays.loading')} role="group">
                  {skeleton ?? ['w-3/5', 'w-2/5'].map(width => <div key={width} className={ROW}>
                    <Skeleton variant="avatar" className="visible size-6 shrink-0" /><Skeleton className={cn('visible', width)} />
                  </div>)}
                </div>}
              </div>
            </div>
          );
        })}
      </div>
      {!loading && !selected && needle ? <div role="status" className="grid shrink-0 justify-items-center gap-1 px-3 pb-5 pt-6 text-center">
        <span className="max-w-full break-words text-kit-title text-kit-foreground">{t('kitOverlays.emptyTitle', { query })}</span>
        <span className="text-kit-small text-kit-muted-foreground">{emptyHint}</span>
      </div> : null}
      {selected && <div aria-hidden="true" className="hidden shrink-0 flex-wrap gap-x-4 gap-y-1 px-3 pb-1 pt-2 text-kit-micro text-kit-muted-foreground sm:flex">
        <span><Kbd className="mr-1 bg-kit-surface-4">↑ ↓</Kbd>{t('kitOverlays.choose')}</span>
        <span><Kbd className="mr-1 bg-kit-surface-4">{t('kitOverlays.enter')}</Kbd>{t('kitOverlays.open')}</span>
        {(parent || selected.actions?.length) && <span><Kbd className="mr-1 bg-kit-surface-4">{/* i18n-exempt: name of a key, written the same on every keyboard */}Tab</Kbd>{parent ? t('kitOverlays.back') : t('kitOverlays.resultActions')}</span>}
      </div>}
      <span role="status" className="sr-only">{announcement}</span>
    </Layer>
  );
}
