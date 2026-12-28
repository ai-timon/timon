'use client';

import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS_INSET } from '../states';

export const MAP_STYLES = ['synapses', 'sky', 'pillars', 'current', 'roots', 'twigs', 'lanes'] as const;
export type MapStyle = typeof MAP_STYLES[number];

export interface BrainNote {
  path: string;
  title: string;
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
const HEIGHT = 460;

function position(style: MapStyle, index: number, total: number, folder: number, groups: number) {
  const phase = index * Math.PI * (3 - Math.sqrt(5));
  const radius = Math.sqrt((index + 1) / total);
  const x = Math.cos(phase) * radius;
  const y = Math.sin(phase) * radius;
  const row = (folder + 0.5) / groups;
  const angle = row * Math.PI * 2;
  switch (style) {
    case 'sky': return { x: 400 + x * 370, y: 230 + y * 204 };
    case 'pillars': return { x: 40 + 720 * (row + x * 0.3 / groups), y: 230 + y * 208 };
    case 'current': return { x: 400 + Math.cos(phase) * radius * 200, y: 230 + y * 200 };
    case 'roots': return { x: 400 + (row - 0.5) * 700 * radius + x * 45, y: 24 + 410 * radius };
    case 'twigs': return { x: 400 + (Math.cos(angle) * 310 + x * 46) * radius, y: 230 + (Math.sin(angle) * 155 + y * 52) * radius };
    case 'lanes': return { x: 400 + 365 * x, y: 20 + 420 * (row + y * 0.3 / groups) };
    case 'synapses': return { x: 400 + Math.cos(angle) * 190 + x * 172, y: 230 + Math.sin(angle) * 100 + y * 104 };
  }
}

function layout(notes: readonly BrainNote[], style: MapStyle, now: number, width: number) {
  const folders = Array.from(new Set(notes.map(note => note.folder))).sort();
  const folderIndex = new Map(folders.map((name, i) => [name, i]));
  const inks = new Map(folders.map((name, i) => [name, INKS[Math.min(i % 12, 6)]]));
  const byPath = new Map(notes.map(note => [note.path, note]));
  const connected = new Set<string>();
  const edges = notes.flatMap(note => note.links.map(path => {
    connected.add(note.path);
    connected.add(path);
    if (!byPath.has(path)) byPath.set(path, { path, title: path, folder: '', links: [] });
    return { from: note.path, to: path };
  }));
  const recent = new Set(notes.filter(note => note.modifiedAt !== undefined && note.modifiedAt <= now && now - note.modifiedAt < RECENT_MS)
    .sort((a, b) => b.modifiedAt! - a.modifiedAt!).slice(0, Math.min(14, Math.ceil(notes.length * 0.035))));
  const points = new Map(Array.from(byPath.values(), (note, i) => {
    const { x, y } = position(style, i, byPath.size, folderIndex.get(note.folder) ?? 0, folders.length || 1);
    // Scale the space between notes, keeping titles and tap targets legible in a narrow island.
    return [note.path, {
      x: 12 + x / WIDTH * (width - 24), y, note, recent: recent.has(note), ghost: i >= notes.length, ink: inks.get(note.folder),
    }] as const;
  }));
  const summary = t('kitProduct.summary', { notes: notes.length, links: edges.length, unlinked: notes.filter(note => !connected.has(note.path)).length });
  return { points, edges, inks, summary };
}

export const BrainGraph = memo(function BrainGraph({ notes, style, now, selected, onOpen }: {
  notes: readonly BrainNote[]; style: MapStyle; now: number; selected?: string; onOpen: (path: string) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(WIDTH);
  useEffect(() => {
    if (!viewport.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  const { points, edges, inks, summary } = useMemo(() => layout(notes, style, now, width), [notes, style, now, width]);
  const [zoom, setZoom] = useState(1);
  const pinch = useRef(0);
  const [hover, setHover] = useState<string>();
  const id = useId();
  const density = Math.min(1, notes.length / 2000);
  const neighbours = new Set(edges.flatMap(edge => edge.from === selected ? [edge.to] : edge.to === selected ? [edge.from] : []));
  const occupied: { left: number; right: number; y: number }[] = [];
  const scale = (v: number) => setZoom(Math.max(1, Math.min(6, v)));
  return <figure className="grid min-w-0 gap-2 rounded-kit-card bg-kit-surface-sunken p-3">
    <figcaption className="text-kit-small tabular-nums text-kit-muted-foreground">{summary}</figcaption>
    <div ref={viewport} className={cn('min-w-0 max-h-[60dvh] overflow-auto rounded-kit-item', KIT_FOCUS_INSET)} tabIndex={0} role="group" aria-label={summary}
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
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={summary} style={{ width: zoom * 100 + '%', touchAction: 'pan-x pan-y' }}>
        <defs><radialGradient id={id} className="text-kit-primary-glow"><stop stopColor="currentColor" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></radialGradient></defs>
        {edges.map(({ from, to }, index) => {
          const a = points.get(from)!;
          const b = points.get(to)!;
          const active = selected === from || selected === to;
          return <line key={index} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            className={active ? 'stroke-kit-primary-glow' : 'stroke-kit-foreground-2'} strokeDasharray={b.ghost ? '3 4' : undefined}
            opacity={active ? 1 : (0.4 - density * 0.32) * (selected ? 0.5 : 1)} />;
        })}
        {Array.from(points.values(), ({ note, x, y, ink, recent, ghost }) => {
          const active = note.path === selected;
          const hovered = note.path === hover;
          const show = hovered || notes.length <= 30 || (notes.length <= 500 && (recent || active));
          // Reserve the title's bounds before painting it. Try the other side near an edge or another title.
          const labelWidth = show ? Array.from(note.title).reduce((size, char) => size + (char.charCodeAt(0) > 255 ? 12 : 9), 0) : 0;
          const left = show ? [x + 8, x - 8 - labelWidth].find(l => l >= 0 && l + labelWidth <= width &&
            !occupied.some(rect => Math.abs(rect.y - y) < 17 && l < rect.right && l + labelWidth > rect.left)) : undefined;
          if (left !== undefined) occupied.push({ left, right: left + labelWidth, y });
          return <g key={note.path} transform={`translate(${x} ${y})`} className={cn(ink, !ghost && 'cursor-pointer')}
            opacity={!selected || active || hovered || neighbours.has(note.path) ? 1 : 0.5}
            onPointerEnter={() => setHover(note.path)} onPointerLeave={() => setHover(undefined)}
            onClick={() => { if (!ghost) onOpen(note.path); }}>
            <title>{note.title}</title>
            {recent && <circle r="16" fill={`url(#${id})`} />}
            <circle r={active ? 6 : 2.5 - density * 1.5} className={ghost ? 'fill-kit-muted-foreground' : 'fill-current'} />
            <circle r={notes.length > 500 ? 4 : 12} fill="transparent" />
            {left !== undefined && <text x={left - x} y="4" className="fill-kit-foreground stroke-kit-surface-sunken text-kit-small [paint-order:stroke]" strokeWidth="4">{note.title}</text>}
          </g>;
        })}
      </svg>
    </div>
    <ul className="flex flex-wrap gap-2">{Array.from(inks, ([folder, ink]) => folder && <li key={folder} className={cn('rounded-kit-chip bg-kit-surface-1 px-2 py-1 text-kit-small', ink)}>{folder}</li>)}</ul>
  </figure>;
});
