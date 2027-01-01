'use client';

import { useId, useMemo, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { CircleAlert, Heart, Moon, Pin, Search, X } from 'lucide-react';
import { useMobile } from '@/hooks/use-mobile';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { IconButton } from '../actions/icon-button';
import { Input } from '../actions/input';
import { PillTabs } from '../actions/pill-tabs';
import { Select } from '../actions/select';
import { cn } from '../cn';
import { Count } from '../display/count';
import { KIT_FILL, KIT_FOCUS, KIT_FOCUS_INSET } from '../states';
import { BrainGraph, folderInks, MAP_STYLES, topFolder, type BrainNote, type MapStyle } from './brain-page-graph';

export type { BrainNote, MapStyle };
type View = 'memory' | 'galaxy' | 'dreams';
const VIEWS: View[] = ['memory', 'galaxy', 'dreams'];
const SCOPES = ['global', 'project', 'role'] as const;
const ICONS = { pitfall: CircleAlert, decision: Pin, preference: Heart };
const DECISIONS = { later: 'ghost', refuse: 'secondary', accept: 'primary' } as const;
type Decision = keyof typeof DECISIONS;

const ROW = cn('flex w-full min-w-0 rounded-kit-item text-start', KIT_FOCUS_INSET, KIT_FILL);
const PROPERTIES = [
  '[&_dl]:grid [&_dl]:grid-cols-[96px_minmax(0,1fr)] [&_dl]:gap-x-3 [&_dl]:gap-y-2 [&_dl]:text-kit-small',
  '[&_dt]:text-kit-muted-foreground [&_dd]:min-w-0 [&_dd]:break-words [&_dd]:font-semibold [&_dd]:text-kit-foreground',
].join(' ');
const BODY = [
  'grid gap-2 break-words text-kit-body text-kit-foreground-2',
  '[&_a]:font-semibold [&_a]:text-kit-primary-text [&_a]:underline [&_a]:underline-offset-4',
].join(' ');

export interface BrainPageProps extends ComponentProps<'section'> {
  notes: readonly BrainNote[];
  now: number;
  rules: readonly {
    id: string; scope: typeof SCOPES[number]; type: keyof typeof ICONS; sentence: string; date: string; source?: string;
    /** The project or the role it belongs to: each one gets its own group. */
    scopeName?: string;
  }[];
  dreams: readonly {
    id: string; kind: 'merge' | 'link' | 'archive'; title: string; sources: readonly string[];
    /** One sentence: why this change is proposed. */
    reason?: ReactNode;
  }[];
  /** When the night pass proposed these dreams, already formatted. */
  dreamsAt?: string;
  onDecision: (id: string, action: Decision) => void;
  /** Pass the device preference back in on the next visit. */
  mapStyle?: MapStyle;
  onStyleChange?: (style: MapStyle) => void;
  renderSheet: (props: { title: string; children: ReactNode; onClose: () => void }) => ReactElement;
  onOpenNote: (note: BrainNote) => void;
}

export function BrainPage({ notes, now, rules, dreams, dreamsAt, onDecision, mapStyle, onStyleChange,
  renderSheet, onOpenNote, className, ...props }: BrainPageProps) {
  const [view, setView] = useState<View>('memory');
  const [style, setStyle] = useState<MapStyle>('synapses');
  const [query, setQuery] = useState('');
  const [path, setPath] = useState<string>();
  const phone = useMobile('(max-width: 639px)');
  const heading = useId();
  const match = (text: string) => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const byPath = useMemo(() => new Map(notes.map(note => [note.path, note])), [notes]);
  const inks = useMemo(() => folderInks(notes), [notes]);
  const results = query.trim() ? notes.filter(note => match(note.title) || match(note.path)) : [];
  const selected = path !== undefined ? byPath.get(path) : undefined;
  const close = () => setPath(undefined);

  const dot = (note: BrainNote) => <span aria-hidden="true" className={cn('size-kit-dot-size shrink-0 rounded-full bg-current', inks.get(topFolder(note.folder)))} />;
  const links = (paths: readonly string[]) => paths.map((target, i) => {
    const note = byPath.get(target);
    return note ? <button type="button" key={i} onClick={() => setPath(target)}
      className={cn(ROW, 'h-kit-phone-action-height items-center gap-2 px-2 text-kit-ui kit-coarse:min-h-kit-touch-target [--kit-fill:transparent]')}>
      {dot(note)}<span className="min-w-0 flex-1 truncate font-medium text-kit-foreground">{note.title}</span>
      <span className="max-w-[45%] shrink-0 truncate text-kit-small text-kit-muted-foreground">{note.folder}</span>
    </button> : <span key={i} className="flex h-kit-phone-action-height items-center gap-2 px-2 text-kit-ui text-kit-muted-foreground">
      <span aria-hidden="true" className="size-kit-dot-size shrink-0 rounded-full bg-kit-muted-foreground/50" />
      <span className="truncate underline decoration-dotted underline-offset-4">{target}</span>
    </span>;
  });

  const picker = view === 'galaxy' && <Select label={t('kitProduct.graphStyle')} value={mapStyle ?? style}
    className={cn('font-semibold', phone ? 'h-kit-phone-action-height [--kit-fill:var(--kit-surface-4)]' : '[--kit-fill:var(--kit-surface-1)]')}
    options={MAP_STYLES.map(value => ({ value, label: t(`kitProduct.${value}`) }))}
    sheet={(children, onClose) => renderSheet({ title: t('kitProduct.graphStyle'), children, onClose })}
    onValueChange={value => {
      const next = MAP_STYLES.find(option => option === value);
      if (next) { setStyle(next); onStyleChange?.(next); }
    }} />;
  const search = <Input type="search" label={t('kitActions.search')} placeholder={t('kitActions.search')} value={query} icon={<Search />}
    className={phone ? '[--kit-fill:transparent]' : undefined}
    onChange={event => setQuery(event.target.value)} onKeyDown={event => {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing && results[0]) {
        event.preventDefault();
        setPath(results[0].path);
      }
    }} />;

  const detail = selected && <>
    <p className="flex min-w-0 items-center gap-2 text-kit-small text-kit-muted-foreground sm:-mt-3">{dot(selected)}<span className="min-w-0 break-words">{selected.folder} / {selected.path.split('/').at(-1)}</span></p>
    {selected.properties && <div className={PROPERTIES}>{selected.properties}</div>}
    {selected.body && <div className={BODY}>{selected.body}</div>}
    {!!selected.links.length && <section>
      <h3 className="pb-1 text-kit-title tabular-nums">{t('kitProduct.linked')} · {selected.links.length}</h3>
      {links(selected.links)}
    </section>}
    <div className="flex gap-2">
      {phone && <Button className="h-kit-phone-action-height flex-1" onClick={close}>{t('kitProduct.close')}</Button>}
      <Button className="h-kit-phone-action-height max-sm:flex-1" variant="primary" onClick={() => onOpenNote(selected)}>{t('kitProduct.open')}</Button>
    </div>
  </>;

  const groups = SCOPES.flatMap(scope => {
    const inScope = rules.filter(rule => rule.scope === scope && match(rule.sentence));
    return Array.from(new Set(inScope.map(rule => rule.scopeName)), name => ({ scope, name, rules: inScope.filter(rule => rule.scopeName === name) }));
  });
  const memory = <div className="grid gap-4 p-2">
    {groups.map(group => <section key={group.scope + (group.name ?? '')}>
      <h3 className="flex items-center gap-2 px-2 pb-1 text-kit-small font-semibold text-kit-muted-foreground">
        {t(`kitProduct.${group.scope}`)}{group.name && ' ' + group.name}<Count value={group.rules.length} />
      </h3>
      {group.rules.map(rule => {
        const Icon = ICONS[rule.type];
        const line = <>
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-kit-inline bg-kit-surface-2 text-kit-foreground-2"><Icon className="size-kit-icon-size-sm" /></span>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-kit-ui font-semibold text-kit-foreground">{rule.sentence}</span>
            <span className="block text-kit-small text-kit-muted-foreground">{t(`kitProduct.${rule.type}`)}</span>
          </span>
          <span className="shrink-0 text-kit-micro tabular-nums text-kit-faint-foreground">{rule.date}</span>
        </>;
        const open = rule.source !== undefined && rule.source === selected?.path;
        return rule.source && byPath.has(rule.source)
          ? <button type="button" key={rule.id} onClick={() => setPath(rule.source)}
            className={cn(ROW, 'gap-3 p-3', open ? '[--kit-fill:var(--kit-control)]' : '[--kit-fill:transparent]')}>{line}</button>
          : <div key={rule.id} className="flex min-w-0 gap-3 p-3">{line}</div>;
      })}
    </section>)}
  </div>;

  const proposals = <div className="grid gap-3">{dreams.map(dream => <article key={dream.id} className="grid gap-2.5 rounded-kit-card bg-kit-surface-1 p-4">
    <h3 className="flex min-w-0 items-center gap-2 text-kit-title text-kit-foreground">
      <Moon role="img" aria-label={t(`kitProduct.${dream.kind}`)} className="size-kit-icon-size-sm shrink-0 text-kit-primary-text" />
      <span className="min-w-0 break-words">{dream.title}</span>
    </h3>
    {dream.reason && <p className="text-kit-small text-kit-foreground-2">{dream.reason}</p>}
    <div className="flex flex-wrap gap-1.5">{dream.sources.map((source, i) => {
      const note = byPath.get(source);
      const chip = 'inline-flex h-6 max-w-full items-center rounded-kit-chip px-2.5 text-kit-micro font-semibold text-kit-foreground-2';
      return note ? <button type="button" key={i} onClick={() => setPath(source)}
        className={cn(chip, "relative [--kit-fill:var(--kit-surface-2)] kit-coarse:before:absolute kit-coarse:before:-inset-2 kit-coarse:before:content-['']", KIT_FILL, KIT_FOCUS)}><span className="truncate">{note.title}</span></button>
        : <span key={i} className={cn(chip, 'bg-kit-surface-2')}><span className="truncate">{source}</span></span>;
    })}</div>
    <div className="flex flex-wrap justify-end gap-2">{(Object.keys(DECISIONS) as Decision[]).map(decision =>
      <Button className="h-kit-phone-action-height" key={decision} variant={DECISIONS[decision]}
        onClick={() => onDecision(dream.id, decision)}>{t(`kitProduct.${decision}`)}</Button>)}</div>
  </article>)}</div>;

  return <section {...props} className={cn('flex min-w-0 items-stretch gap-kit-island-gap text-kit-foreground', className)}>
    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:rounded-kit-island sm:bg-kit-surface-0 sm:p-2">
      <header className="flex min-h-kit-control-height flex-wrap items-center gap-3 sm:min-h-14 sm:px-3">
        <h1 className="text-kit-h2 max-sm:sr-only">{t('kitProduct.brain')}</h1>
        <PillTabs aria-label={t('kitProduct.brain')} phonePills value={view}
          options={VIEWS.map(value => ({ value, label: t(`kitProduct.${value}`) }))}
          onValueChange={value => {
            const next = VIEWS.find(option => option === value);
            if (next) { setView(next); close(); }
          }} />
        {view === 'dreams' && dreams.length > 0 && <p className="ms-auto text-kit-micro tabular-nums text-kit-muted-foreground max-sm:px-3">
          {t('kitProduct.pending', { count: dreams.length })}{dreamsAt && ' · ' + t('kitProduct.passAt', { time: dreamsAt })}
        </p>}
        {!phone && view !== 'dreams' && <div className="ms-auto flex min-w-0 items-center gap-2 [&_label]:sr-only">
          {picker}<div className="w-[220px] min-w-0">{search}</div>
        </div>}
      </header>
      <section aria-labelledby={heading} className="grid min-w-0 gap-3 max-sm:rounded-kit-island max-sm:bg-kit-surface-0 max-sm:p-2">
        <h2 className="sr-only" id={heading}>{t(`kitProduct.${view}`)}</h2>
        {view !== 'dreams' && query.trim() && (results.length > 0 || groups.length === 0 || view === 'galaxy') &&
          <div className="max-h-48 min-w-0 overflow-auto rounded-kit-card bg-kit-surface-1 p-2">
            {results.length ? links(results.map(note => note.path)) : <p role="status" className="p-2 text-kit-small text-kit-muted-foreground">{t('kitProduct.noNotes')}</p>}
          </div>}
        {view === 'memory' && memory}
        {view === 'galaxy' && <BrainGraph notes={notes} now={now} style={mapStyle ?? style} selected={selected?.path} onOpen={setPath} />}
        {view === 'dreams' && proposals}
      </section>
      {/* Within reach of the thumb, and always there while the list scrolls. */}
      {phone && view !== 'dreams' && <div className="sticky bottom-2 flex min-w-0 items-center gap-1 rounded-full bg-kit-surface-3 p-1 shadow-kit-2 [&_label]:sr-only [&>div]:min-w-0 [&>div:last-child]:shrink-0 [&>div:first-child]:flex-1">
        {search}{picker}
      </div>}
    </div>
    {selected && (phone ? renderSheet({ title: selected.title, children: <div className="grid gap-3">{detail}</div>, onClose: close })
      : <aside aria-label={selected.title} className="flex w-kit-drawer-width max-w-[42%] shrink-0 flex-col gap-4 rounded-kit-island bg-kit-surface-0 p-5">
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 break-words text-kit-h2">{selected.title}</h2>
          <IconButton size="sm" aria-label={t('kitProduct.close')} icon={<X />} onClick={close} />
        </div>
        {detail}
      </aside>)}
  </section>;
}
