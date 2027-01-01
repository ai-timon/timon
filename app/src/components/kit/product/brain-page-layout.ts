/**
 * Where the notes of the vault go in each of the seven styles. Pure geometry:
 * `brain-page-graph.tsx` paints it. A position only depends on the notes, so
 * the same vault always draws the same picture.
 */

export const MAP_STYLES = ['synapses', 'sky', 'pillars', 'current', 'roots', 'twigs', 'lanes'] as const;
export type MapStyle = typeof MAP_STYLES[number];

export interface GraphNode {
  id: string;
  /** Index of its top folder. */
  group: number;
  /** The rest of its folder's path. */
  sub: string;
  degree: number;
  modifiedAt: number;
}
type Point = { x: number; y: number };
/** A note of the lanes is a bar standing on the floor; everywhere else it is a point. */
export type Place = Point & { bar?: { width: number; height: number } };
export interface FolderLabel extends Point { group: number; anchor: 'start' | 'middle' | 'end'; count?: boolean; room: number }
export interface Shape { d: string; group?: number; kind: 'branch' | 'twig' | 'rim' | 'orbit' }
export interface Block { x: number; y: number; width: number; height: number; group?: number; kind: 'vault' | 'folder' | 'sub' | 'pillar' }
export interface GraphLayout {
  places: Map<string, Place>;
  folders: FolderLabel[];
  shapes: Shape[];
  blocks: Block[];
  /** Notes folded into a "+ n". */
  folded: (Point & { count: number })[];
  hubs: { x: number; y: number; group?: number }[];
  disc?: Point & { r: number };
  horizon?: number;
  /** The path of a link, or null when the style keeps it out of sight. */
  link: (from: string, to: string) => string | null;
}

const TURN = Math.PI * 2;
const TOP = -Math.PI / 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** A steady number in [0, 1) from a note's path. */
function chance(id: string, salt: number): number {
  let hash = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i += 1) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822519);
  return ((hash ^ hash >>> 13) >>> 0) / 4294967296;
}
const n1 = (value: number): string => value.toFixed(1);
const at = (centre: Point, angle: number, radius: number): Point => ({ x: centre.x + Math.cos(angle) * radius, y: centre.y + Math.sin(angle) * radius });
const curve = (from: Point, control: Point, to: Point): string => `M${n1(from.x)} ${n1(from.y)}Q${n1(control.x)} ${n1(control.y)} ${n1(to.x)} ${n1(to.y)}`;
const cubic = (from: Point, a: Point, b: Point, to: Point): string =>
  `M${n1(from.x)} ${n1(from.y)}C${n1(a.x)} ${n1(a.y)} ${n1(b.x)} ${n1(b.y)} ${n1(to.x)} ${n1(to.y)}`;
const straight = (from: Point, to: Point): string => `M${n1(from.x)} ${n1(from.y)}L${n1(to.x)} ${n1(to.y)}`;

/** The longer a link, the closer it passes to the centre: near notes stay joined straight, far ones travel in a bundle. */
const gathered = (centre: Point, reach: number, strength: number) => (from: Point, to: Point): string => {
  const pull = strength * Math.min(1, Math.hypot(to.x - from.x, to.y - from.y) / (2 * reach));
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  return curve(from, { x: middle.x + (centre.x - middle.x) * pull, y: middle.y + (centre.y - middle.y) * pull }, to);
};

/** `pinned` is a note that a full folder may not fold away. */
export function layoutGraph(style: MapStyle, nodes: readonly GraphNode[], groupCount: number, width: number, height: number, pinned?: string): GraphLayout {
  const total = nodes.length;
  const few = total <= 30;
  const side = Math.min(width, height);
  const centre = { x: width / 2, y: height / 2 };
  const folders = Array.from({ length: groupCount }, (_, group) => nodes.filter(node => node.group === group));
  const largest = Math.max(1, ...folders.map(folder => folder.length));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const places = new Map<string, Place>();
  const out: GraphLayout = { places, folders: [], shapes: [], blocks: [], folded: [], hubs: [], link: () => null };
  const between = (draw: (from: Place, to: Place) => string | null) => (from: string, to: string): string | null => {
    const a = places.get(from);
    const b = places.get(to);
    return a && b ? draw(a, b) : null;
  };

  switch (style) {
    /* One sunflower head per folder around an ellipse, the most linked notes at its heart. */
    case 'synapses': {
      const wide = width > height;
      const orbit = { x: wide ? Math.min(width * 0.34, height * 0.62) : width * 0.29, y: wide ? height * 0.3 : height * 0.32 };
      const reach = side * (few ? 0.2 : 0.16);
      folders.forEach((folder, group) => {
        const angle = TOP + group / groupCount * TURN;
        const heart = groupCount === 1 ? centre : { x: centre.x + Math.cos(angle) * orbit.x, y: centre.y + Math.sin(angle) * orbit.y };
        [...folder].sort((a, b) => b.degree - a.degree).forEach((node, rank) => {
          places.set(node.id, folder.length === 1 ? heart : at(heart, rank * GOLDEN + group, Math.sqrt((rank + 0.5) / largest) * reach));
        });
        const extent = Math.sqrt(folder.length / largest) * reach;
        out.folders.push({ group, x: heart.x, y: Math.max(12, heart.y - extent - 14), anchor: 'middle', room: 160 });
      });
      out.link = between(gathered(centre, side / 2, 0.5));
      return out;
    }
    /* A star per note, constellations between the most linked ones only. */
    case 'sky': {
      const spread = side * (few ? 0.17 : 0.2);
      for (const k of [0.28, 0.46]) {
        const [rx, ry] = [width * k, height * k];
        out.shapes.push({ kind: 'orbit', d: `M${n1(centre.x - rx)} ${n1(centre.y)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(rx * 2)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-rx * 2)} 0` });
      }
      folders.forEach((folder, group) => {
        const angle = 0.4 + group / groupCount * TURN;
        const heart = groupCount === 1 ? centre : { x: centre.x + Math.cos(angle) * width * 0.3, y: centre.y + Math.sin(angle) * height * 0.29 };
        for (const node of folder) {
          const turn = chance(node.id, 1) * TURN;
          const far = chance(node.id, 2) ** 0.7 * spread;
          places.set(node.id, { x: heart.x + Math.cos(turn) * far * 1.3, y: heart.y + Math.sin(turn) * far });
        }
        out.folders.push({ group, x: heart.x, y: Math.min(height - 12, heart.y + spread * 1.05), anchor: 'middle', room: 160 });
      });
      const ranked = nodes.map(node => node.degree).sort((a, b) => b - a);
      const central = few ? 1 : Math.max(2, ranked[Math.min(40, Math.round(total * 0.12))] ?? 2);
      out.link = (from, to) => ((byId.get(from)?.degree ?? 0) >= central && (byId.get(to)?.degree ?? 0) >= central
        ? between(straight)(from, to) : null);
      return out;
    }
    /* A pillar per folder on the horizon, its oldest notes at the foot. Links between folders pass below. */
    case 'pillars': {
      const floor = height * 0.76;
      const ceiling = height * 0.1;
      const column = width / groupCount;
      const thick = Math.min(column * 0.5, 44);
      out.horizon = floor;
      folders.forEach((folder, group) => {
        const x = column * (group + 0.5);
        const tall = (floor - ceiling) * (0.25 + 0.75 * Math.sqrt(folder.length / largest));
        const files = Math.max(1, Math.min(6, Math.ceil(folder.length / 40)));
        const rows = Math.ceil(folder.length / files);
        out.blocks.push({ kind: 'pillar', group, x: x - thick / 2, y: floor - tall, width: thick, height: tall });
        [...folder].sort((a, b) => a.modifiedAt - b.modifiedAt).forEach((node, index) => {
          places.set(node.id, {
            x: x + (index % files - (files - 1) / 2) * Math.min(thick / files, 8),
            y: floor - 6 - (Math.floor(index / files) + 0.5) / rows * (tall - 12),
          });
        });
        out.folders.push({ group, x, y: floor + 18, anchor: 'middle', room: column - 6 });
      });
      out.link = (from, to) => {
        const [a, b] = [byId.get(from), byId.get(to)];
        if (!a || !b || a.group === b.group) return null;
        const [x1, x2] = [column * (a.group + 0.5), column * (b.group + 0.5)];
        return curve({ x: x1, y: floor + 2 }, { x: (x1 + x2) / 2, y: floor + 2 + Math.abs(x2 - x1) * 0.25 }, { x: x2, y: floor + 2 });
      };
      return out;
    }
    /* The disc: a sector per folder marked on the rim, the most linked notes near the centre, the unlinked ones at the edge. */
    case 'current': {
      const rim = Math.min(width, height) * 0.45;
      const most = Math.max(1, ...nodes.map(node => node.degree));
      let start = TOP;
      out.disc = { ...centre, r: rim };
      folders.forEach((folder, group) => {
        const sweep = folder.length / Math.max(1, total) * TURN;
        const [from, to] = [at(centre, start + 0.03, rim + 6), at(centre, start + sweep - 0.03, rim + 6)];
        out.shapes.push({ kind: 'rim', group, d: `M${n1(from.x)} ${n1(from.y)}A${n1(rim + 6)} ${n1(rim + 6)} 0 ${sweep - 0.06 > Math.PI ? 1 : 0} 1 ${n1(to.x)} ${n1(to.y)}` });
        for (const node of folder) {
          const angle = start + sweep * (0.06 + chance(node.id, 3) * 0.88);
          const far = node.degree === 0 ? 0.95 : 0.16 + 0.72 * (1 - node.degree / most) ** 1.2 * (0.7 + chance(node.id, 4) * 0.3) + chance(node.id, 5) * 0.08;
          places.set(node.id, at(centre, angle, rim * far));
        }
        start += sweep;
      });
      out.link = between(straight);
      return out;
    }
    /* A radial tree: the vault at the centre, the folders around it, the notes on the rim. */
    case 'roots': {
      const rim = Math.min(width * 0.62, height - 56) / 2;
      const gap = groupCount > 1 ? 0.08 : 0;
      let start = TOP;
      out.hubs.push(centre);
      folders.forEach((folder, group) => {
        const sweep = (TURN - gap * groupCount) * folder.length / Math.max(1, total);
        const middle = start + sweep / 2;
        const fork = at(centre, middle, rim * 0.38);
        out.hubs.push({ ...fork, group });
        out.shapes.push({ kind: 'branch', group, d: straight(centre, fork) });
        [...folder].sort((a, b) => a.sub.localeCompare(b.sub) || a.modifiedAt - b.modifiedAt).forEach((node, index) => {
          const angle = start + sweep * (index + 0.5) / folder.length;
          const leaf = at(centre, angle, rim);
          places.set(node.id, leaf);
          out.shapes.push({ kind: 'twig', group, d: cubic(fork, at(centre, middle, rim * 0.62), at(centre, angle, rim * 0.72), leaf) });
        });
        const side = Math.cos(middle);
        const tag = at(centre, middle, rim + 16);
        out.folders.push({ group, ...tag, anchor: side > 0.3 ? 'start' : side < -0.3 ? 'end' : 'middle', room: Math.max(40, side > 0.3 ? width - tag.x : side < -0.3 ? tag.x : 160) });
        start += sweep + gap;
      });
      out.link = between(gathered(centre, rim, 0.85));
      return out;
    }
    /* The same tree lying down, read like a table of contents. A full folder folds its last notes. */
    case 'twigs': {
      const CAP = 24;
      const root = { x: 18, y: centre.y };
      const [forks, leaves] = [Math.max(118, width * 0.3), Math.max(190, width * 0.52)];
      const lines = folders.reduce((sum, folder) => sum + Math.min(folder.length, CAP + 1), 0);
      const step = (height - 40) / Math.max(1, lines);
      let y = 20;
      out.hubs.push(root);
      folders.forEach((folder, group) => {
        const shown = Math.min(folder.length, CAP);
        const tall = step * Math.min(folder.length, CAP + 1);
        const fork = { x: forks, y: y + tall / 2 };
        const twig = (leaf: Point): void => {
          out.shapes.push({ kind: 'twig', group, d: cubic(fork, { x: (forks + leaves) / 2, y: fork.y }, { x: (forks + leaves) / 2, y: leaf.y }, leaf) });
        };
        out.hubs.push({ ...fork, group });
        out.shapes.push({ kind: 'branch', group, d: cubic(root, { x: (root.x + forks) / 2, y: root.y }, { x: (root.x + forks) / 2, y: fork.y }, fork) });
        const visible = [...folder].sort((a, b) => b.modifiedAt - a.modifiedAt || b.degree - a.degree).slice(0, CAP);
        const kept = folder.find(node => node.id === pinned);
        if (kept && !visible.includes(kept)) visible[CAP - 1] = kept;
        visible.forEach((node, index) => {
          const leaf = { x: leaves, y: y + (index + 0.5) * step };
          places.set(node.id, leaf);
          twig(leaf);
        });
        if (folder.length > shown) {
          const leaf = { x: leaves, y: y + (CAP + 0.5) * step };
          out.folded.push({ ...leaf, count: folder.length - shown });
          twig(leaf);
        }
        out.folders.push({ group, x: forks - 8, y: fork.y - 11, anchor: 'end', count: true, room: forks - 12 });
        y += tall;
      });
      out.link = between((from, to) => curve(from, { x: Math.min(width - 12, from.x + 30 + Math.abs(to.y - from.y) * 0.4), y: (from.y + to.y) / 2 }, to));
      return out;
    }
    /* A partition: the vault, its folders, their own folders, then a bar per note, taller when it has more links. */
    case 'lanes': {
      const [pad, gap] = [14, 2];
      const nested = nodes.some(node => node.sub);
      const rows = { vault: 26, folder: 30, sub: nested ? 26 : 0 };
      const floor = height - pad;
      const folderTop = pad + rows.vault + 2 * gap;
      const subTop = folderTop + rows.folder + 2 * gap;
      const barTop = subTop + rows.sub + (nested ? 2 * gap : 0);
      const room = width - pad * 2 - gap * (groupCount - 1);
      let x = pad;
      out.blocks.push({ kind: 'vault', x: pad, y: pad, width: width - pad * 2, height: rows.vault });
      folders.forEach((folder, group) => {
        const wide = room * folder.length / Math.max(1, total);
        out.blocks.push({ kind: 'folder', group, x, y: folderTop, width: wide, height: rows.folder });
        out.folders.push({ group, x: x + 8, y: folderTop + rows.folder / 2, anchor: 'start', room: wide - 12 });
        const subs = [...new Set(folder.map(node => node.sub))].sort();
        const inner = wide - gap * (subs.length - 1);
        let left = x;
        for (const sub of subs) {
          const members = folder.filter(node => node.sub === sub).sort((a, b) => a.modifiedAt - b.modifiedAt);
          const span = inner * members.length / folder.length;
          if (nested) out.blocks.push({ kind: 'sub', group, x: left, y: subTop, width: span, height: rows.sub });
          const each = span / members.length;
          members.forEach((node, index) => {
            const tall = (floor - barTop) * (0.35 + 0.65 * Math.min(1, Math.sqrt(node.degree) / 3));
            places.set(node.id, { x: left + index * each, y: floor - tall, bar: { width: Math.max(0.6, each - (each > 3 ? 1 : 0)), height: tall } });
          });
          left += span + gap;
        }
        x += wide + gap;
      });
      return out;
    }
  }
}
