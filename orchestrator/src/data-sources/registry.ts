/**
 * The catalogue of live figures a blank widget may show: Timon's own
 * (`builtin.ts`) and the ones plugins register (`ctx.dataSources`, API 44).
 *
 * A source is read for ONE account and answers what that account may see. The
 * page of a widget never reaches this module: it receives values, through the
 * widget's own card, and has no network.
 *
 * What a plugin's source may cost is bounded here, not trusted to its author:
 * one read at a time per account, none more often than its interval, 15 seconds
 * and 64 KiB each. A read that fails keeps the last good value, with its age.
 */
import { dbApi } from '../db.js';
import { ownerViewer } from '../kanban-step-templates.js';
import { outsidePluginRequest } from '../plugins/als.js';
import { callIntegration, integrationJson, parseIntegrationValue } from '../plugins/integration-primitives.js';
import type { PluginDataSourceDefinition, PluginDataSourceHandle } from '../plugins/sdk-contract/data-sources.js';
import type { PluginJsonValue } from '../plugins/sdk-contract/integration.js';
import { redactDeep } from '../secrets/redact.js';
import type { DbViewer } from '../users/owned.js';
import { userAllows } from '../users/permissions.js';

export const MAX_SOURCES_PER_PLUGIN = 16;
export const MAX_VALUE_BYTES = 64 * 1024;
/** An agent reads every sample of the catalogue at once. */
export const MAX_SAMPLE_BYTES = 4 * 1024;
const READ_TIMEOUT_MS = 15_000;
/** Announced changes of one source are grouped over this long. */
const CHANGE_GAP_MS = 2_000;
const MAX_READINGS = 500;

/** A built-in source that has no figure yet, and will: neither a failure nor a zero. */
export class DataSourceNotReady extends Error {}

/**
 * - `live`: `value` was read within the source's interval;
 * - `waiting`: Timon is still gathering it, no value yet;
 * - `failing`: the last read failed, `value` is the last good one, if any;
 * - `off`: nothing answers to this id now (plugin disabled, removed);
 * - `denied`: the account may not use the plugin, no value.
 */
export type DataSourceStatus = 'live' | 'waiting' | 'failing' | 'off' | 'denied';

export type DataSourceReading = {
  status: DataSourceStatus;
  title: string | null;
  /** When `value` was read. */
  at: number | null;
  value: PluginJsonValue;
};

export type DataSourceInfo = {
  id: string;
  title: string;
  description: string;
  /** The plugin that provides it, `null` for Timon. */
  plugin: string | null;
  refreshSeconds: number;
  /** A made-up value of the same shape. */
  sample: PluginJsonValue;
};

type Source = DataSourceInfo & {
  /** Shortest time between two announced changes. */
  changeGapMs: number;
  signal: AbortSignal;
  read(viewer: DbViewer, signal: AbortSignal): Promise<PluginJsonValue>;
};

export type BuiltinSource = Omit<DataSourceInfo, 'plugin'> & {
  changeGapMs?: number;
  read(viewer: DbViewer): PluginJsonValue | Promise<PluginJsonValue>;
};

type Kept = {
  source: Source;
  status: DataSourceStatus;
  at: number | null;
  value: PluginJsonValue;
  checkedAt: number;
  stale: boolean;
  pending: Promise<void> | null;
};

/** `ownerUserId` is null when the change may concern any account. */
export type DataSourceListener = (id: string, ownerUserId: string | null) => void;

const sources = new Map<string, Source>();
const readings = new Map<string, Kept>();
const listeners = new Set<DataSourceListener>();
const announced = new Map<string, { owners: Set<string | null>; timer: ReturnType<typeof setTimeout> | null; last: number }>();

const bytesOf = (value: PluginJsonValue): number => Buffer.byteLength(JSON.stringify(value), 'utf8');

/** Under the depth `redactDeep` stops at: what lies below it would keep its secrets. */
const MAX_NESTING = 10;
const nesting = (value: PluginJsonValue): number =>
  (value === null || typeof value !== 'object' ? 0 : 1 + Math.max(0, ...Object.values(value).map(nesting)));

/** `value` as a widget may show it: plain JSON within the bounds, the vault's secrets masked. Throws otherwise. */
export function cleanFigures(value: unknown): PluginJsonValue {
  const json = integrationJson(value);
  if (nesting(json) > MAX_NESTING) throw new Error(`the value is nested more than ${MAX_NESTING} levels deep`);
  const clean = redactDeep(json);
  if (bytesOf(clean) > MAX_VALUE_BYTES) throw new Error(`the value exceeds ${MAX_VALUE_BYTES} bytes`);
  return clean;
}

function mayUse(source: Source, viewer: DbViewer): boolean {
  if (source.plugin === null) return true;
  const user = dbApi.getUserById(viewer.id);
  return user?.status === 'active' && userAllows(user, dbApi.listPermissionsForUser(user.id), `plugin:${source.plugin}`);
}

/** What `ownerUserId` may bind a widget to, Timon's own first. */
export function listDataSources(ownerUserId: string): DataSourceInfo[] {
  const viewer = ownerViewer(ownerUserId);
  if (!viewer) return [];
  return [...sources.values()]
    .filter((source) => mayUse(source, viewer))
    .sort((a, b) => Number(a.plugin !== null) - Number(b.plugin !== null) || a.id.localeCompare(b.id))
    .map(({ id, title, description, plugin, refreshSeconds, sample }) => ({ id, title, description, plugin, refreshSeconds, sample }));
}

async function refresh(source: Source, viewer: DbViewer, kept: Kept): Promise<void> {
  kept.stale = false;
  try {
    // The page that asked belongs to a person's request: the source is read as nobody's.
    const value = cleanFigures(await outsidePluginRequest(() => callIntegration(
      (signal) => source.read(viewer, signal), { timeoutMs: READ_TIMEOUT_MS, signals: [source.signal] },
    )));
    Object.assign(kept, { status: 'live', at: Date.now(), value });
  } catch (error) {
    kept.status = error instanceof DataSourceNotReady ? 'waiting' : 'failing';
    if (kept.status === 'failing' && !source.signal.aborted) {
      // The page is told "not answering", never this text: a plugin's error may quote an address or a key.
      console.warn(`[data-sources] ${source.id}: ${redactDeep(error instanceof Error ? error.message : 'read failed').slice(0, 300)}`);
    }
  } finally {
    kept.checkedAt = Date.now();
    kept.pending = null;
  }
}

/** The current value for one account, read again only when its interval is over or a change was announced. */
export async function readDataSource(ownerUserId: string, id: string): Promise<DataSourceReading> {
  const source = sources.get(id);
  if (!source) return { status: 'off', title: null, at: null, value: null };
  const viewer = ownerViewer(ownerUserId);
  const key = `${id}\n${ownerUserId}`;
  if (!viewer || !mayUse(source, viewer)) {
    readings.delete(key);
    return { status: 'denied', title: source.title, at: null, value: null };
  }
  let kept = readings.get(key);
  if (kept?.source !== source) {
    kept = { source, status: 'waiting', at: null, value: null, checkedAt: 0, stale: true, pending: null };
  }
  // Last used last: the map drops from its front.
  readings.delete(key);
  readings.set(key, kept);
  while (readings.size > MAX_READINGS) readings.delete(readings.keys().next().value!);
  if (kept.stale || Date.now() - kept.checkedAt >= source.refreshSeconds * 1000) {
    kept.pending ??= refresh(source, viewer, kept);
  }
  if (kept.pending) await kept.pending;
  // Withdrawn while it was being read.
  if (sources.get(id) !== source) return { status: 'off', title: source.title, at: kept.at, value: kept.value };
  return { status: kept.status, title: source.title, at: kept.at, value: kept.value };
}

/** Called when a source has something new, comes or goes. A listener reads it again. */
export function onDataSourceChange(listener: DataSourceListener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function tell(id: string, owner: string | null): void {
  for (const listener of listeners) {
    try { listener(id, owner); } catch (error) { console.warn(`[data-sources] a listener failed: ${(error as Error).message}`); }
  }
}

/** `null`: for every account. */
export function announceDataSource(id: string, ownerUserId: string | null = null): void {
  const source = sources.get(id);
  if (!source) return;
  let entry = announced.get(id);
  if (!entry) announced.set(id, entry = { owners: new Set(), timer: null, last: 0 });
  const waiting = entry;
  waiting.owners.add(ownerUserId);
  if (waiting.timer) return;
  waiting.timer = setTimeout(() => {
    const owners = waiting.owners.has(null) || waiting.owners.size > MAX_READINGS ? [null] : [...waiting.owners];
    waiting.owners.clear();
    waiting.timer = null;
    waiting.last = Date.now();
    for (const owner of owners) {
      if (owner !== null) {
        const kept = readings.get(`${id}\n${owner}`);
        if (kept) kept.stale = true;
      } else {
        for (const kept of readings.values()) if (kept.source === source) kept.stale = true;
      }
      tell(id, owner);
    }
  }, Math.max(100, waiting.last + source.changeGapMs - Date.now()));
  waiting.timer.unref?.();
}

function add(source: Source): () => void {
  if (sources.has(source.id)) throw new Error(`data source \`${source.id}\` is already registered`);
  sources.set(source.id, source);
  tell(source.id, null);
  return () => {
    if (sources.get(source.id) !== source) return;
    sources.delete(source.id);
    for (const [key, kept] of readings) if (kept.source === source) readings.delete(key);
    const waiting = announced.get(source.id);
    if (waiting?.timer) clearTimeout(waiting.timer);
    announced.delete(source.id);
    tell(source.id, null);
  };
}

export function registerBuiltinSource({ read, changeGapMs = CHANGE_GAP_MS, ...info }: BuiltinSource): () => void {
  return add({
    ...info, plugin: null, changeGapMs, signal: new AbortController().signal,
    read: async (viewer) => read(viewer),
  });
}

function text(value: unknown, name: string, max: number, oneLine: boolean): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  // eslint-disable-next-line no-control-regex
  if (!trimmed || trimmed.length > max || (oneLine && /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(trimmed))) {
    throw new Error(`data source: \`${name}\` must be ${oneLine ? 'one line' : 'a text'} of 1 to ${max} characters`);
  }
  return trimmed;
}

/** What `ctx.dataSources.register` does. Everything is copied: a definition changed later changes nothing. */
export function registerPluginSource(pluginId: string, definition: PluginDataSourceDefinition): PluginDataSourceHandle {
  if (typeof definition?.id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(definition.id)) {
    throw new Error('data source: `id` must be 1 to 40 lowercase letters, digits or `-`, starting with a letter');
  }
  const { schema, read } = definition;
  if (typeof read !== 'function') throw new Error('data source: `read` must be a function');
  if (typeof schema?.parse !== 'function') throw new Error('data source: `schema` must have a `parse` function');
  const refreshSeconds = definition.refreshSeconds ?? 60;
  if (!Number.isSafeInteger(refreshSeconds) || refreshSeconds < 10 || refreshSeconds > 3600) {
    throw new Error('data source: `refreshSeconds` must be a whole number from 10 to 3600');
  }
  const title = text(definition.title, 'title', 80, true);
  const description = text(definition.description, 'description', 1000, false);
  let sample: PluginJsonValue;
  try { sample = cleanFigures(parseIntegrationValue(schema, definition.sample)); } catch { throw new Error('data source: `sample` does not pass its own `schema`'); }
  if (bytesOf(sample) > MAX_SAMPLE_BYTES) throw new Error(`data source: \`sample\` exceeds ${MAX_SAMPLE_BYTES} bytes`);
  if ([...sources.values()].filter((source) => source.plugin === pluginId).length >= MAX_SOURCES_PER_PLUGIN) {
    throw new Error(`data source: at most ${MAX_SOURCES_PER_PLUGIN} per plugin`);
  }

  const id = `${pluginId}/${definition.id}`;
  const life = new AbortController();
  const remove = add({
    id, title, description, plugin: pluginId, refreshSeconds, sample, changeGapMs: CHANGE_GAP_MS, signal: life.signal,
    async read(viewer, signal) {
      const value = await read.call(definition, Object.freeze({ ownerUserId: viewer.id, signal }));
      // A schema's message quotes the value it refused: only the fact is logged.
      try { return parseIntegrationValue(schema, value); } catch { throw new Error('the value does not pass its schema'); }
    },
  });
  const dispose = (): void => {
    remove();
    life.abort(new Error('the source was withdrawn'));
  };
  return Object.freeze({
    changed(ownerUserId?: string): void { if (!life.signal.aborted) announceDataSource(id, ownerUserId ?? null); },
    dispose,
  });
}
