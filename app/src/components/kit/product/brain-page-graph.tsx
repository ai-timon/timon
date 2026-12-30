'use client';

import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS_INSET } from '../states';
import { layoutGraph, MAP_STYLES, type GraphNode, type MapStyle } from './brain-page-layout';

export { MAP_STYLES, type MapStyle };

export interface BrainNote {
  path: string;
  title: string;
  /** "Garden / Sowing": the first name gives the colour, the rest its place inside. */
  folder: string;
  modifiedAt?: number;
  links: readonly string[];
  properties?: ReactNode;
  body?: ReactNode;
}

const INKS = ['text-kit-tag-teal-ink', 'text-kit-tag-azure-ink', 'text-kit-tag-violet-ink',
  'text-kit-tag-orchid-ink', 'text-kit-tag-rose-ink', 'text-kit-tag-sand-ink', 'text-kit-primary-text'];
const RECENT_MS = 48 * 60 * 60 * 1000;
const WIDTH = 800;
const ALL_TITLES = 30;
const SOME_TITLES = 500;

export function topFolder(folder: string): string {
  return folder.split('/')[0]!.trim();
}

/** The folders in the order the notes name them, each with its ink: the graph, the legend and the lists agree. */
export function folderInks(notes: readonly BrainNote[]): Map<string, string> {
  const names = Array.from(new Set(notes.map(note => topFolder(note.folder)))).sort();
  return new Map(names.map((name, index) => [name, INKS[Math.min(index % 12, 6)]!]));
}

function read(notes: readonly BrainNote[], now: number) {
  const inks = folderInks(notes);
  const groups = Array.from(inks.keys());
  const byPath = new Map(notes.map(note => [note.path, note]));
  const ghosts = new Map<string, string>();
  const degree = new Map<string, number>();
  const edges = notes.flatMap(note => note.links.map(to => {
    // A note that is only linked to, not written yet, stands next to the first one that names it.
    if (!byPath.has(to) && !ghosts.has(to)) ghosts.set(to, topFolder(note.folder));
    for (const end of [note.path, to]) degree.set(end, (degree.get(end) ?? 0) + 1);
    return { from: note.path, to };
  }));
  const node = (id: string, folder: string, sub: string, modifiedAt: number): GraphNode =>
    ({ id, group: groups.indexOf(folder), sub, degree: degree.get(id) ?? 0, modifiedAt });
  const nodes = [
    ...notes.map(note => node(note.path, topFolder(note.folder), note.folder.split('/').slice(1).join('/').trim(), note.modifiedAt ?? 0)),
    ...Array.from(ghosts, ([path, folder]) => node(path, folder, '', 0)),
  ];
  const recent = new Set(notes.filter(note => note.modifiedAt !== undefined && note.modifiedAt <= now && now - note.modifiedAt < RECENT_MS)
    .sort((a, b) => b.modifiedAt! - a.modifiedAt!).slice(0, Math.min(14, Math.ceil(notes.length * 0.035))).map(note => note.path));
  const counts = groups.map(name => notes.filter(note => topFolder(note.folder) === name).length);
  const summary = t('kitProduct.summary', { notes: notes.length, links: edges.length, unlinked: notes.filter(note => !degree.get(note.path)).length });
  return { inks, groups, counts, byPath, ghosts, edges, nodes, recent, summary };
}

/** Roughly what Inter 600 takes at 11 px; ideographs are square. */
const measure = (text: string): number => Array.from(text).reduce((size, char) => size + (char.charCodeAt(0) > 0x2fff ? 11.5 : 6.4), 0);
function shorten(text: string, room: number): string {
  if (measure(text) <= room) return text;
  const kept = Array.from(text);
  while (kept.length > 1 && measure(kept.join('')) > room - 8) kept.pop();
  return kept.join('').trimEnd() + '…';
}
const sparkle = (r: number): string => `M0 ${-r}Q0 0 ${r} 0Q0 0 0 ${r}Q0 0 ${-r} 0Q0 0 0 ${-r}Z`;
const HALO = 'pointer-events-none text-kit-micro font-semibold stroke-kit-surface-sunken [paint-order:stroke] [stroke-linejoin:round]';

export const BrainGraph = memo(function BrainGraph({ notes, style, now, selected, onOpen }: {
  notes: readonly BrainNote[]; style: MapStyle; now: number; selected?: string; onOpen: (path: string) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(WIDTH);
  // A phone holds the same picture upright.
  const height = width < 480 ? 560 : 500;
  useEffect(() => {
    if (!viewport.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  const { inks, groups, counts, byPath, ghosts, edges, nodes, recent, summary } = useMemo(() => read(notes, now), [notes, now]);
  // Only the folded style needs to know the selection: it keeps that note out of the fold.
  const pinned = style === 'twigs' ? selected : undefined;
  const plan = useMemo(() => layoutGraph(style, nodes, Math.max(1, groups.length), width, height, pinned), [style, nodes, groups, width, height, pinned]);
  const [zoom, setZoom] = useState(1);
  const pinch = useRef(0);
  const [hover, setHover] = useState<string>();
  const id = useId().replace(/[^\w-]/g, '');
  const scale = (value: number) => setZoom(Math.max(1, Math.min(6, value)));

  // From 10 to 2,000 notes the shape stays: the points shrink, the links fade.
  const crowd = Math.max(0, Math.min(1, Math.log10(Math.max(1, notes.length) / 10) / 2.3));
  const dot = 2.6 - 1.6 * crowd;
  const veil = 0.42 - 0.34 * crowd;
  const inkOf = (group: number): string => inks.get(groups[group] ?? '') ?? 'text-kit-muted-foreground';
  const neighbours = new Set(edges.flatMap(edge => edge.from === selected ? [edge.to] : edge.to === selected ? [edge.from] : []));
  const groupOf = useMemo(() => new Map(nodes.map(node => [node.id, node.group])), [nodes]);
  const stars = style === 'sky';
  const bars = style === 'lanes';
  const trees = style === 'roots' || style === 'twigs' || bars;
  const titleOf = (path: string): string => byPath.get(path)?.title ?? path;
  const radius = (node: GraphNode): number => dot * (1 + Math.min(2.2, Math.sqrt(node.degree) * 0.35)) * (style === 'pillars' ? 0.85 : 1);

  // Titles claim their room in order: the selection, the folders, the recent notes, then the others. One that finds none is left out.
  const taken: { left: number; right: number; y: number }[] = [];
  const claim = (text: string, y: number, ...starts: number[]): number | undefined => {
    const size = measure(text);
    const left = starts.find(start => start >= 2 && start + size <= width - 2 && y > 6 && y < height - 4
      && !taken.some(box => Math.abs(box.y - y) < 13 && start < box.right + 4 && start + size > box.left - 4));
    if (left !== undefined) taken.push({ left, right: left + size, y });
    return left;
  };
  const beside = (path: string): number | undefined => {
    const place = plan.places.get(path);
    if (!place || bars) return undefined;
    const text = titleOf(path);
    return claim(text, place.y, place.x + 9, place.x - 9 - measure(text));
  };
  const titles = new Map<string, number>();
  const write = (path: string): void => {
    if (titles.has(path)) return;
    const left = beside(path);
    if (left !== undefined) titles.set(path, left);
  };
  if (selected) write(selected);
  const folderTitles = plan.folders.map(folder => {
    const name = groups[folder.group];
    if (!name) return null;
    const text = shorten(name + (folder.count ? ' · ' + counts[folder.group] : ''), folder.room);
    if (folder.room < 24) return null;
    const size = measure(text);
    const wanted = folder.anchor === 'start' ? folder.x : folder.anchor === 'end' ? folder.x - size : folder.x - size / 2;
    const left = claim(text, folder.y, Math.max(4, Math.min(width - size - 4, wanted)));
    return left === undefined ? null : { text, left, y: folder.y, group: folder.group };
  });
  if (hover) write(hover);
  if (notes.length <= SOME_TITLES) recent.forEach(write);
  if (notes.length <= ALL_TITLES) nodes.forEach(node => write(node.id));
  // A count of folded notes steps aside rather than disappear.
  const folds = plan.folded.map(fold => ({ ...fold, left: claim('+ ' + fold.count, fold.y, fold.x + 8, fold.x + 96, fold.x + 150) ?? fold.x + 8 }));
  const recentSize = Math.max(14, dot * 9);

  return <figure className="grid min-w-0 gap-2 rounded-kit-card bg-kit-surface-sunken p-3">
    <div ref={viewport} className={cn('max-h-[70dvh] min-w-0 overflow-auto rounded-kit-item', KIT_FOCUS_INSET)} tabIndex={0} role="group" aria-label={summary}
      onKeyDown={event => {
        if (event.key === '+' || event.key === '=') scale(zoom + 0.5);
        if (event.key === '-') scale(zoom - 0.5);
        if (event.key === '0') scale(1);
      }}
      onTouchMove={event => {
        const [a, b] = Array.from(event.touches);
        if (!a || !b) return;
        const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch.current) scale(zoom * distance / pinch.current);
        pinch.current = distance;
      }} onTouchEnd={() => { pinch.current = 0; }} onTouchCancel={() => { pinch.current = 0; }}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary} data-map={style} className="block fill-none"
        style={{ width: zoom * 100 + '%', touchAction: 'pan-x pan-y' }}>
        <defs>
          <radialGradient id={id + 'glow'} className="text-kit-primary-glow">
            <stop stopColor="currentColor" stopOpacity=".8" /><stop offset=".35" stopColor="currentColor" stopOpacity=".28" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id + 'horizon'} x2="0" y2="1" className="text-kit-glow-warm">
            <stop stopColor="currentColor" stopOpacity="0" /><stop offset=".5" stopColor="currentColor" stopOpacity=".45" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id + 'flare'} x2="0" y2="1" className="text-kit-primary-glow">
            <stop stopColor="currentColor" stopOpacity="0" /><stop offset="1" stopColor="currentColor" stopOpacity=".35" />
          </linearGradient>
          {style === 'pillars' && groups.map((name, group) => <linearGradient key={name} id={id + 'pillar' + group} x2="0" y2="1" className={inkOf(group)}>
            <stop stopColor="currentColor" stopOpacity="0" /><stop offset="1" stopColor="currentColor" stopOpacity=".28" />
          </linearGradient>)}
        </defs>
        {plan.disc && <circle cx={plan.disc.x} cy={plan.disc.y} r={plan.disc.r} className="fill-kit-foreground/[.03]" />}
        {plan.horizon !== undefined && <rect y={plan.horizon - 10} width={width} height="20" fill={`url(#${id}horizon)`} />}
        {plan.blocks.map((block, index) => <rect key={index} x={block.x} y={block.y} width={Math.max(0.6, block.width)} height={block.height}
          rx={Math.min(block.kind === 'pillar' ? 2 : block.kind === 'sub' ? 6 : 8, block.width / 2)}
          fill={block.kind === 'pillar' ? `url(#${id}pillar${block.group})` : undefined}
          className={block.kind === 'vault' ? 'fill-kit-foreground/10' : cn(inkOf(block.group ?? 0), block.kind === 'folder' ? 'fill-current [fill-opacity:.3]' : block.kind === 'sub' && 'fill-current [fill-opacity:.18]')} />)}
        {plan.shapes.map((shape, index) => <path key={index} d={shape.d} strokeLinecap="round" strokeDasharray={shape.kind === 'orbit' ? '2 5' : undefined}
          strokeWidth={shape.kind === 'rim' ? 3 : shape.kind === 'branch' ? 1.6 : 0.8}
          strokeOpacity={shape.kind === 'rim' ? 1 : shape.kind === 'branch' ? 0.6 : shape.kind === 'orbit' ? 0.2 : Math.max(0.12, veil)}
          className={cn('stroke-current', shape.group === undefined ? 'text-kit-muted-foreground' : inkOf(shape.group))} />)}
        {plan.hubs.map((hub, index) => <circle key={index} cx={hub.x} cy={hub.y} r={hub.group === undefined ? 5 : 4}
          className={cn('fill-current', hub.group === undefined ? 'text-kit-foreground' : inkOf(hub.group))} />)}
        {edges.map(({ from, to }, index) => {
          const lit = selected === from || selected === to || hover === from || hover === to;
          // A tree already draws its folders: a link only shows for the note in hand.
          if (trees && !lit) return null;
          const d = plan.link(from, to);
          return d && <path key={index} d={d} strokeDasharray={ghosts.has(to) ? '3 4' : undefined}
            className={cn('stroke-current', lit ? 'text-kit-primary-glow' : stars || style === 'pillars' ? 'text-kit-foreground-2' : inkOf(groupOf.get(from) ?? 0))}
            strokeWidth={lit ? 1.4 : 0.8} strokeOpacity={lit ? 0.9 : (stars ? 0.3 : style === 'pillars' ? veil / 2 : veil) * (selected ? 0.55 : 1)} />;
        })}
        {nodes.map(node => {
          const place = plan.places.get(node.id);
          if (!place) return null;
          const ghost = ghosts.has(node.id);
          const active = node.id === selected;
          const fresh = recent.has(node.id);
          const size = radius(node);
          const dim = selected && !active && node.id !== hover && !neighbours.has(node.id);
          return <g key={node.id} transform={`translate(${place.x.toFixed(1)} ${place.y.toFixed(1)})`} opacity={dim ? 0.5 : stars && node.degree < 4 && !fresh ? 0.6 : 1}
            className={cn(ghost ? 'text-kit-muted-foreground' : stars ? 'text-kit-foreground' : inkOf(node.group), !ghost && 'cursor-pointer')}
            onPointerEnter={() => setHover(node.id)} onPointerLeave={() => setHover(undefined)}
            onClick={() => { if (!ghost) onOpen(node.id); }}>
            <title>{titleOf(node.id)}</title>
            {place.bar ? <>
              {fresh && <rect x="-2" y="-18" width={place.bar.width + 4} height="18" fill={`url(#${id}flare)`} />}
              <rect width={place.bar.width} height={place.bar.height} className={active || fresh ? 'fill-kit-primary-glow' : 'fill-current [fill-opacity:.6]'} />
              <rect y={-place.y} width={place.bar.width} height={height} fill="transparent" />
            </> : <>
              {fresh && <circle r={recentSize} fill={`url(#${id}glow)`} />}
              {stars && node.degree >= 4 ? <path d={sparkle(size * 2.6)} className="fill-current" /> : <circle r={size} className="fill-current" />}
              {fresh && <circle r={Math.max(1, size * 0.55)} className="fill-kit-primary-glow" />}
              {active && <circle r={dot * 3.6 + 3} strokeWidth="1.5" className="stroke-kit-primary-glow" />}
              <circle r={notes.length > SOME_TITLES ? 4 : 12} fill="transparent" />
            </>}
          </g>;
        })}
        {bars && <text x="24" y="31" className={cn(HALO, 'fill-kit-foreground')}>{shorten(t('kitProduct.vault', { count: notes.length }), width / 2)}</text>}
        {bars && selected && <text x={width - 24} y="31" textAnchor="end" className={cn(HALO, 'fill-kit-primary-text')}>{shorten(titleOf(selected), width / 2 - 40)}</text>}
        {folderTitles.map(title => title && <text key={title.group} x={title.left} y={title.y + 4} strokeWidth="4"
          className={cn(HALO, bars ? 'fill-kit-foreground' : trees ? 'fill-kit-foreground-2' : 'fill-kit-muted-foreground', stars && 'italic')}>{title.text}</text>)}
        {folds.map(({ left, y, count }) => <text key={y} x={left} y={y + 4} strokeWidth="4" className={cn(HALO, 'fill-kit-muted-foreground')}>+ {count}</text>)}
        {Array.from(titles, ([path, left]) => <text key={path} x={left} y={plan.places.get(path)!.y + 4} strokeWidth="4" opacity={selected && path !== selected && !neighbours.has(path) ? 0.7 : 1}
          className={cn(HALO, path === selected || path === hover ? 'fill-kit-foreground' : 'fill-kit-foreground-2')}>{titleOf(path)}</text>)}
      </svg>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <ul className="flex min-w-0 flex-wrap gap-2">{groups.map((folder, index) => folder && <li key={folder}
        className="flex h-7 items-center gap-1.5 rounded-kit-chip bg-kit-surface-0 px-2.5 text-kit-micro tabular-nums text-kit-foreground-2">
        <span aria-hidden="true" className={cn('size-kit-dot-size rounded-full bg-current', inkOf(index))} />
        <span className="font-semibold text-kit-foreground">{folder}</span>{counts[index]}
      </li>)}</ul>
      <figcaption className="ms-auto text-kit-micro tabular-nums text-kit-muted-foreground">{summary}</figcaption>
    </div>
  </figure>;
});
