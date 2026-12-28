'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_FOCUS_INSET } from '../states';
import { Layer, usePhone, type LayerProps } from './dialog-layer';

const LIMIT = 5;
const SETTLE_MS = 300;
const groups = ['agents', 'conversations', 'actions', 'pages'] as const;
type Group = typeof groups[number];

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
  skeleton?: ReactNode;
  expert?: boolean;
  onSwitchToExpert?: () => void;
  onQueryChange?: (query: string) => void;
  shortcut?: boolean;
}

function match(label: string, query: string) {
  const index = label.toLocaleLowerCase().indexOf(query);
  if (!query || index < 0) return label;
  return <>{label.slice(0, index)}<strong className="font-semibold text-kit-foreground">{label.slice(index, index + query.length)}</strong>{label.slice(index + query.length)}</>;
}

export function CommandPalette({ results, loading, skeleton, expert, onSwitchToExpert, onQueryChange, shortcut = true,
  className, open, onOpenChange, ...props }: CommandPaletteProps) {
  const id = useId();
  const phone = usePhone();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Group[]>([]);
  const [index, setIndex] = useState(0);
  const [parent, setParent] = useState<CommandResult>();
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const needle = query.trim().toLocaleLowerCase();
  const labels = {
    agents: t('kitOverlays.agents'), conversations: t('kitOverlays.conversations'),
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
    if (!shortcut) return;
    function keyboard(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.isComposing && !e.defaultPrevented) {
        e.preventDefault();
        onOpenChange(true);
      }
    }
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  }, [shortcut, onOpenChange]);
  useEffect(() => {
    if (!open || !loading) { setPending(false); return; }
    const timer = setTimeout(() => setPending(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [open, loading]);
  useEffect(() => {
    if (!open) {
      setQuery('');
      setParent(undefined);
      setIndex(0);
      setExpanded([]);
      setAnnouncement('');
    }
  }, [open]);

  const matches = results.filter(row => needle
    ? [row.label, row.detail].some(text => text?.toLocaleLowerCase().includes(needle))
    : row.recent || row.waiting);
  const visible = matches.filter(row => expert || !row.expert);
  if (!expert && onSwitchToExpert && matches.length > visible.length) {
    visible.push({ id: id + '-switch', label: t('kitOverlays.expert'), group: 'actions', run: onSwitchToExpert });
  }
  const options: CommandResult[] = [];
  const sections = groups.map(group => {
    const rows = parent
      ? (group === 'actions' ? parent.actions?.map(row => ({ ...row, group })) ?? [] : [])
      : visible.filter(row => row.group === group);
    const offset = options.length;
    const clipped: CommandResult[] = expanded.includes(group) ? rows : rows.slice(0, LIMIT);
    if (rows.length > clipped.length) {
      clipped.push({ id: id + group, group, label: t('kitOverlays.seeAll', { count: rows.length }), run: () => setExpanded([...expanded, group]) });
    }
    options.push(...clipped);
    return { group, offset, rows: clipped };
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
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active, selected?.id, open]);

  function launch(row: CommandResult) {
    if (row.id !== id + row.group) onOpenChange(false);
    row.run();
  }
  return (
    <Layer {...props} open={open} onOpenChange={onOpenChange} initialFocus="input" aria-labelledby={id + '-title'}
      placement="justify-center sm:items-start sm:px-4 sm:pt-[calc(15*var(--timon-vvh,100dvh)/100)]"
      animation="h-full w-full animate-in fade-in duration-kit-fast motion-safe:zoom-in-[.98] sm:h-auto sm:max-h-[90%] sm:w-kit-palette-width"
      className={cn('flex-col-reverse gap-2 overflow-hidden p-2 pb-[calc(.5rem+env(safe-area-inset-bottom))] sm:flex-col sm:rounded-kit-dialog sm:pb-2', className)}>
      <div className="flex shrink-0 items-center gap-2 px-2">
        <Search aria-hidden="true" className="size-kit-icon-size text-kit-muted-foreground" />
        <label id={id + '-title'} htmlFor={id} className="sr-only">{t('kitOverlays.search')}</label>
        <input id={id} type="text" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={id + '-list'}
          aria-activedescendant={selected ? id + '-' + active : undefined} value={query} placeholder={t('kitOverlays.search')}
          className={cn('h-12 min-w-0 flex-1 rounded-kit-item bg-transparent px-2 text-kit-title font-normal placeholder:text-kit-muted-foreground kit-coarse:text-base', KIT_FOCUS_INSET)}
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
              setIndex((active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
            } else if (selected && event.key === 'Enter') {
              event.preventDefault();
              launch(selected);
            }
          }} />
        {phone && <Button variant="ghost" size="lg" onClick={() => onOpenChange(false)}>{t('kitOverlays.cancel')}</Button>}
      </div>
      <div ref={list} role="listbox" aria-labelledby={id + '-title'} id={id + '-list'} className="flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain">
        {sections.map(({ group, rows, offset }) => {
          const waiting = !parent && group === 'conversations' && pending && loading;
          if (!rows.length && !waiting) return null;
          return (
            <div key={group} role="group" aria-labelledby={id + group} className="shrink-0">
              <div id={id + group} className="px-3 py-1 text-kit-small font-semibold text-kit-muted-foreground">{parent?.label ?? labels[group]}</div>
              {waiting && <div aria-busy="true">{skeleton ?? t('kitOverlays.loading')}</div>}
              {rows.map((row, i) => (
                <div key={row.id} role="option" id={id + '-' + (offset + i)} aria-selected={offset + i === active}
                  className="flex h-12 cursor-pointer items-center gap-2 rounded-kit-item px-3 text-kit-foreground-2 aria-selected:bg-kit-surface-4 aria-selected:text-kit-foreground sm:h-10 kit-coarse:min-h-kit-touch-target"
                  onPointerMove={() => setIndex(offset + i)} onMouseDown={e => e.preventDefault()} onClick={() => launch(row)}>
                  {row.icon}
                  <span className="truncate">{match(row.label, needle)}</span>
                  {row.detail && <span className="truncate text-kit-small text-kit-muted-foreground">{match(row.detail, needle)}</span>}
                  <span className="ml-auto">{row.shortcut}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {!loading && !selected && needle ? <div role="status" className="p-3 text-kit-foreground-2">{t('kitOverlays.empty', { query })}</div>
        : <span role="status" className="sr-only">{announcement}</span>}
    </Layer>
  );
}
