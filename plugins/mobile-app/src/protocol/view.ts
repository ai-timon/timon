/**
 * The mobile contract: what a plugin may send to be drawn on a phone. The app holds the same checks
 * (`pluginView.ts` in timon-mobile-app), so a change here goes there too. No dependency on React,
 * Node or the network.
 */
export const maxViewBytes = 64 * 1024;
export const pluginPath = 'plugins/timon-remote-phone/mobile/v1/';
export const mobileMarker = 'timonapp.mobile.v1';
export const pluginId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-z0-9-]{3,40}$/.test(id) && id !== 'hooks' && id !== 'timon-remote-phone';

export class ViewFault extends Error {
  path: string;
  rule: string;
  constructor(path: string, rule: string) {
    super(path + ' / ' + rule);
    this.path = path;
    this.rule = rule;
  }
}

function ensure(condition: unknown, path: string, rule: string): asserts condition {
  if (!condition) throw new ViewFault(path, rule);
}
type Read<T> = (raw: unknown, path: string) => T;
const string =
  (max: number): Read<string> =>
  (raw, path) => {
    ensure(
      typeof raw === 'string' &&
        raw.trim() &&
        !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e]/.test(raw) &&
        [...raw].length <= max,
      path,
      'text[1..' + max + ']',
    );
    return raw;
  };
const number: Read<number> = (raw, path) => {
  ensure(typeof raw === 'number' && Number.isFinite(raw) && Math.abs(raw) <= Number.MAX_SAFE_INTEGER, path, 'number');
  return raw;
};
const flag: Read<boolean> = (raw, path) => {
  ensure(typeof raw === 'boolean', path, 'boolean');
  return raw;
};
function choice<const T extends string | number>(...values: T[]): Read<T> {
  return (raw, path) => {
    ensure(values.includes(raw as T), path, values.join('|'));
    return raw as T;
  };
}
function array<T>(read: Read<T>, max: number, min = 1): Read<T[]> {
  return (raw, path) => {
    ensure(Array.isArray(raw) && raw.length >= min && raw.length <= max, path, 'array[' + min + '..' + max + ']');
    return Array.from(raw, (item, i) => read(item, path + '[' + i + ']'));
  };
}
function object<T extends Record<string, unknown>>(shape: { [P in keyof T]: Read<T[P]> }): Read<T> {
  return (raw, path) => {
    ensure(raw && typeof raw === 'object' && !Array.isArray(raw), path, 'object');
    for (const k of Object.keys(raw)) ensure(Object.hasOwn(shape, k), path + '.' + k, 'extra');
    const result = {} as T;
    for (const k in shape) {
      ensure(Object.hasOwn(raw, k), path + '.' + k, 'missing');
      result[k] = shape[k]((raw as Record<string, unknown>)[k], path + '.' + k);
    }
    return result;
  };
}
const label = string(120),
  short = string(240),
  body = string(1000);
const tone = choice('info', 'success', 'warning', 'danger');
const point = object({ label: string(48), value: number });
const row = object({ label, value: short });
// The shapes are closed. Adding a block here also gives its type to the rendering engine.
const forms = {
  hero: object({
    type: choice('hero'),
    label,
    value: short,
    icon: choice('game', 'code', 'mail', 'calendar', 'music', 'project', 'pulse', 'star'),
  }),
  section: object({ type: choice('section'), label }),
  progress: object({ type: choice('progress'), label, value: number, total: number }),
  metric: object({ type: choice('metric'), label, value: number }),
  text: object({ type: choice('text'), label, value: body }),
  item: object({ type: choice('item'), label, value: short }),
  empty: object({ type: choice('empty'), value: short }),
  notice: object({ type: choice('notice'), tone, label, value: short }),
  status: object({ type: choice('status'), tone, label, value: string(80) }),
  tags: object({ type: choice('tags'), label, items: array(string(48), 16) }),
  details: object({ type: choice('details'), label, value: body }),
  table: object({ type: choice('table'), label, rows: array(row, 20) }),
  checklist: object({
    type: choice('checklist'),
    label,
    items: array(object({ label, done: flag }), 20),
  }),
  timeline: object({ type: choice('timeline'), label, items: array(row, 16) }),
  chart: object({
    type: choice('chart'),
    label,
    kind: choice('line', 'bar'),
    points: array(point, 32, 2),
  }),
  donut: object({ type: choice('donut'), label, parts: array(point, 8, 2) }),
  tree: object({
    type: choice('tree'),
    label,
    branches: array(object({ label, items: array(label, 10) }), 8),
  }),
  flow: object({
    type: choice('flow'),
    label,
    steps: array(object({ label, state: choice('done', 'active', 'waiting', 'blocked') }), 12, 2),
  }),
};
export type PluginBlock = ReturnType<(typeof forms)[keyof typeof forms]>;
export type BlockOf<K extends PluginBlock['type']> = Extract<PluginBlock, { type: K }>;
export const blockTypes = Object.keys(forms);
const block: Read<PluginBlock> = (raw, path) => {
  const kind = (raw as { type?: unknown })?.type;
  ensure(typeof kind === 'string' && Object.hasOwn(forms, kind), path + '.type', blockTypes.join('|'));
  const result = forms[kind as keyof typeof forms](raw, path);
  if (result.type === 'progress')
    ensure(result.total > 0 && result.value >= 0 && result.value <= result.total, path, '0<=value<=total,total>0');
  if (result.type === 'donut')
    ensure(
      result.parts.every((p) => p.value >= 0) && result.parts.some((p) => p.value > 0),
      path + '.parts',
      'nonnegative,sum>0',
    );
  return result;
};
const view = object({ schema: choice(1), title: label, blocks: array(block, 40) });
export type PluginView = ReturnType<typeof view>;
export function checkView(raw: unknown): PluginView {
  const result = view(raw, '$');
  ensure(result.blocks.length === 1 || !result.blocks.some((b) => b.type === 'empty'), '$.blocks', 'empty_alone');
  ensure(new TextEncoder().encode(JSON.stringify(result)).length <= maxViewBytes, '$', '64KiB');
  return result;
}
export function parseView(json: string) {
  ensure(json.length <= maxViewBytes && new TextEncoder().encode(json).length <= maxViewBytes, '$', '64KiB');
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new ViewFault('$', 'JSON');
  }
  return checkView(value);
}
const entry = object({ id: string(40), label, schema: choice(1) });
const catalog = object({ plugins: array(entry, 100, 0) });
const currentCatalog = object({
  plugins: array(object({ id: string(40), label, schema: choice(1, 2) }), 100, 0),
});
export type PluginEntry = ReturnType<typeof currentCatalog>['plugins'][number];
export function checkCatalog(raw: unknown, version: 1 | 2 = 1): PluginEntry[] {
  const { plugins } = (version === 2 ? currentCatalog : catalog)(raw, '$');
  ensure(
    plugins.every((p) => pluginId(p.id)) && new Set(plugins.map((p) => p.id)).size === plugins.length,
    '$.plugins',
    'ids',
  );
  return plugins;
}

// Pages are produced by the plugin, v1 blocks keep their independent limit.
export const pagePath = 'plugins/timon-remote-phone/mobile/v2/';
export const pageMarker = 'timonapp.mobile.v2';
export const maxPageBytes = 2 * 1024 * 1024;
export const maxIconBytes = 24 * 1024;
export const maxActionBytes = 16 * 1024;

function bounded(value: unknown, max: number) {
  const json = JSON.stringify(value);
  ensure(json && json.length <= max && new TextEncoder().encode(json).length <= max, '$', 'size');
}
const documentHtml: Read<string> = (raw, path) => {
  ensure(typeof raw === 'string' && raw.length <= maxPageBytes && raw.trim() && !raw.includes('\0'), path, 'html');
  return raw;
};
const actionId: Read<string> = (raw, path) => {
  ensure(typeof raw === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(raw), path, 'action');
  return raw;
};
const pageShape = object({
  schema: choice(2),
  title: label,
  html: documentHtml,
  actions: array(object({ id: actionId, label }), 24, 0),
});
export type PluginPage = ReturnType<typeof pageShape>;
export function checkPage(raw: unknown): PluginPage {
  const page = pageShape(raw, '$');
  ensure(new Set(page.actions.map((a) => a.id)).size === page.actions.length, '$.actions', 'duplicate');
  bounded(page, maxPageBytes);
  return page;
}

const uuid: Read<string> = (raw, path) => {
  ensure(
    typeof raw === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(raw),
    path,
    'uuid',
  );
  return raw;
};
export function checkPresentation(raw: unknown) {
  return object({ page: checkPage, ticket: uuid })(raw, '$');
}
export type Presentation = ReturnType<typeof checkPresentation>;

// A call is always relative to the open page. The document chooses no path or header.
const argumentsObject: Read<Record<string, unknown>> = (raw, path) => {
  function verify(value: unknown, depth: number): void {
    ensure(depth <= 12, path, 'depth');
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        ensure(!['__proto__', 'constructor', 'prototype'].includes(key), path, 'key');
        verify(child, depth + 1);
      }
    } else
      ensure(
        value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value),
        path,
        'json',
      );
  }
  ensure(raw && typeof raw === 'object' && !Array.isArray(raw), path, 'object');
  verify(raw, 0);
  return raw as Record<string, unknown>;
};
export function checkAction(raw: unknown) {
  const value = object({ ticket: uuid, requestId: uuid, action: actionId, params: argumentsObject })(raw, '$');
  bounded(value, maxActionBytes);
  return value;
}
export function checkResult(raw: unknown) {
  const value = object({ result: argumentsObject })(raw, '$');
  bounded(value, maxViewBytes);
  return value;
}

// A thumbnail PNG, never an active SVG nor an arbitrary address.
export function checkIcon(raw: unknown) {
  const { png } = object({ png: string(maxIconBytes) })(raw, '$');
  ensure(
    png.length >= 44 && png.length % 4 === 0 && /^iVBORw0KGgoAAAANSUhEUg[A-Za-z0-9+/]+={0,2}$/.test(png),
    '$.png',
    'PNG',
  );
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bits = 0,
    value = 0;
  const bytes: number[] = [];
  for (const char of png.slice(0, 32)) {
    value = (value << 6) | alphabet.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >> bits) & 255);
    }
  }
  for (const i of [16, 20]) {
    const [high, middle, low, size = 0] = bytes.slice(i, i + 4);
    ensure(high === 0 && middle === 0 && low === 0 && size > 0 && size <= 192, '$.png', 'dimensions');
  }
  bounded(raw, maxIconBytes);
  return { png };
}
