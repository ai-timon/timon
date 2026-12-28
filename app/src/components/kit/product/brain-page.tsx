'use client';

import { useId, useMemo, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { AlertTriangle, Bookmark, CheckCheck } from 'lucide-react';
import { useMobile } from '@/hooks/use-mobile';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { Input } from '../actions/input';
import { PillTabs } from '../actions/pill-tabs';
import { Select } from '../actions/select';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { BrainGraph, MAP_STYLES, type BrainNote, type MapStyle } from './brain-page-graph';

export type { BrainNote, MapStyle };
type View = 'memory' | 'galaxy' | 'dreams';
const VIEWS: View[] = ['memory', 'galaxy', 'dreams'];
const SCOPES = ['global', 'project', 'role'] as const;
const ICONS = { pitfall: AlertTriangle, decision: CheckCheck, preference: Bookmark };
const DECISIONS = ['later', 'refuse', 'accept'] as const;

export interface BrainPageProps extends ComponentProps<'section'> {
  notes: readonly BrainNote[];
  now: number;
  rules: readonly { id: string; scope: typeof SCOPES[number]; type: keyof typeof ICONS; sentence: string; date: string; source?: string }[];
  dreams: readonly { id: string; kind: 'merge' | 'link' | 'archive'; title: string; sources: readonly string[] }[];
  onDecision: (id: string, action: typeof DECISIONS[number]) => void;
  /** Pass the device preference back in on the next visit. */
  mapStyle?: MapStyle;
  onStyleChange?: (style: MapStyle) => void;
  renderSheet: (props: { title: string; children: ReactNode; onClose: () => void }) => ReactElement;
  onOpenNote: (note: BrainNote) => void;
}

export function BrainPage({ notes, now, rules, dreams, onDecision, mapStyle, onStyleChange,
  renderSheet, onOpenNote, className, ...props }: BrainPageProps) {
  const [view, setView] = useState<View>('memory');
  const [style, setStyle] = useState<MapStyle>('synapses');
  const [query, setQuery] = useState('');
  const [path, setPath] = useState<string>();
  const phone = useMobile('(max-width: 639px)');
  const heading = useId();
  const match = (text: string) => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const byPath = useMemo(() => new Map(notes.map(note => [note.path, note])), [notes]);
  const results = query.trim() ? notes.filter(note => match(note.title) || match(note.path)) : [];
  const selected = path !== undefined ? byPath.get(path) : undefined;
  const close = () => setPath(undefined);
  const row = cn('flex min-h-kit-touch-target w-full min-w-0 items-center gap-2 rounded-kit-item p-2 text-start text-kit-ui [--kit-fill:transparent]', KIT_FOCUS_INSET, KIT_FILL);
  const links = (paths: readonly string[]) => paths.map((target, i) => {
    const note = byPath.get(target);
    return note ? <button type="button" className={row} key={i} onClick={() => setPath(target)}>
      <span className="truncate">{note.title}</span><span className="truncate text-kit-small text-kit-muted-foreground">{target}</span>
    </button> : <span className="block truncate text-kit-muted-foreground" key={i}>{target}</span>;
  });
  const controls = view !== 'dreams' && <div className="flex min-w-0 items-center gap-2 [&>div]:flex-1 [&_label]:sr-only">
    {view === 'galaxy' && <Select label={t('kitProduct.graphStyle')} value={mapStyle ?? style}
      options={MAP_STYLES.map(value => ({ value, label: t(`kitProduct.${value}`) }))}
      sheet={(children, onClose) => renderSheet({ title: t('kitProduct.graphStyle'), children, onClose })}
      onValueChange={value => {
        const next = MAP_STYLES.find(option => option === value);
        if (next) { setStyle(next); onStyleChange?.(next); }
      }} />}
    <Input type="search" label={t('kitActions.search')} placeholder={t('kitActions.search')} value={query}
      onChange={event => setQuery(event.target.value)} onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing && results[0]) {
          event.preventDefault();
          setPath(results[0].path);
        }
      }} />
  </div>;
  const detail = selected && <>
    <p className="break-all text-kit-small text-kit-muted-foreground">{selected.path}</p>
    {selected.properties}
    <div className="break-words text-kit-body">{selected.body}</div>
    {!!selected.links.length && <section><h3 className="text-kit-title">{t('kitProduct.linked')}</h3>{links(selected.links)}</section>}
    <div className="flex flex-wrap gap-2">
      <Button className="h-kit-phone-action-height" onClick={close}>{t('kitProduct.close')}</Button>
      <Button className="h-kit-phone-action-height" variant="primary" onClick={() => onOpenNote(selected)}>{t('kitProduct.open')}</Button>
    </div>
  </>;
  return <section {...props} className={cn('flex min-w-0 flex-wrap items-start gap-kit-island-gap text-kit-foreground', className)}>
    <div className="grid min-w-0 flex-1 gap-3 rounded-kit-island bg-kit-surface-0 p-kit-island-padding">
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-2">
        <h1 className="text-kit-h1-phone sm:text-kit-h1">{t('kitProduct.brain')}</h1>
        <PillTabs aria-label={t('kitProduct.brain')} phonePills value={view}
          options={VIEWS.map(value => ({ value, label: t(`kitProduct.${value}`) }))}
          onValueChange={value => {
            const next = VIEWS.find(option => option === value);
            if (next) { setView(next); close(); }
          }} />
        {!phone && controls}
      </header>
      <section aria-labelledby={heading} className="grid min-w-0 gap-3">
        <h2 className="sr-only" id={heading}>{t(`kitProduct.${view}`)}</h2>
        {view === 'memory' && SCOPES.map(scope => {
          const group = rules.filter(rule => rule.scope === scope && match(rule.sentence));
          return group.length > 0 && <section key={scope}>
            <h3 className="text-kit-title">{t(`kitProduct.${scope}`)}</h3>
            {group.map(rule => {
              const Icon = ICONS[rule.type];
              const line = <><Icon aria-label={t(`kitProduct.${rule.type}`)} className="size-kit-icon-size shrink-0" />
                <span className="min-w-0 flex-1 break-words">{rule.sentence}</span><span className="text-kit-small tabular-nums text-kit-muted-foreground">{rule.date}</span></>;
              return rule.source && byPath.has(rule.source)
                ? <button type="button" key={rule.id} className={row} onClick={() => setPath(rule.source)}>{line}</button>
                : <div key={rule.id} className="flex items-center gap-2 p-2 text-kit-ui">{line}</div>;
            })}
          </section>;
        })}
        {view === 'galaxy' && <BrainGraph notes={notes} now={now} style={mapStyle ?? style} selected={selected?.path} onOpen={setPath} />}
        {view !== 'dreams' && query.trim() && <div className="max-h-48 min-w-0 overflow-auto">
          {results.length ? links(results.map(note => note.path)) : <p role="status">{t('kitProduct.noNotes')}</p>}
        </div>}
        {view === 'dreams' && dreams.map(dream => <article key={dream.id} className="grid gap-2 rounded-kit-card bg-kit-surface-1 p-kit-card-padding">
          <h3 className="text-kit-title">{t(`kitProduct.${dream.kind}`)} · {dream.title}</h3>
          {links(dream.sources)}
          <div className="flex flex-wrap gap-2">{DECISIONS.map(decision =>
            <Button className="h-kit-phone-action-height" key={decision} variant={decision === 'accept' ? 'primary' : 'ghost'}
              onClick={() => onDecision(dream.id, decision)}>{t(`kitProduct.${decision}`)}</Button>)}</div>
        </article>)}
      </section>
      {phone && controls}
    </div>
    {selected && (phone ? renderSheet({ title: selected.title, children: detail, onClose: close })
      : <aside aria-label={selected.title} className="grid w-kit-drawer-width max-w-[42%] gap-3 rounded-kit-island bg-kit-surface-0 p-kit-island-padding">
        <h2 className="break-words text-kit-h2">{selected.title}</h2>{detail}
      </aside>)}
  </section>;
}
