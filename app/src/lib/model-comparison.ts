/**
 * One request sent from a conversation to two or three models: what the app
 * reads of the daemon's routes (`compare-routes.ts`, "Comparing models through
 * the API" in `public-docs/docs/usage/missions.md`), and how an answer's text
 * is read from the events of the mission that wrote it.
 */
import type { ModelPick } from '@/components/model-picker';
import { pickLabel } from '@/components/model-picker/picker-model';
import { apiErrorMessage, parseApiError, responseErrorMessage } from './api-error';
import { currentLlm, modelsFor, type BackendCatalog } from './backends';
import { cursorAfterPage, historyPageUrl, NO_HISTORY, parseHistoryEvents, type HistoryEvent } from './chat-history-page';
import { t } from './i18n';

export const MIN_COMPARED = 2;
export const MAX_COMPARED = 3;

export type CandidateState = 'waiting' | 'writing' | 'done' | 'failed' | 'stopped' | 'quota';

export type Candidate = {
  mission_id: string;
  backend: string;
  model: string;
  /** What the provider says answered, `null` until it has. */
  answered_model: string | null;
  state: CandidateState;
  duration_ms: number;
  /** At work: what it changed in its copy, `null` once the copies are given up or when its own cannot be read. */
  changes?: Changes | null;
};

/** `answer`: the models only answer. `work`: each changes files, in its own copy of the project. */
export type CompareMode = 'answer' | 'work';

/** `null` lines: not counted, as for a picture. */
export type ChangedFile = { path: string; status: 'added' | 'modified' | 'deleted'; added: number | null; removed: number | null };

/** `total` counts them all, `files` is cut short when there are many. */
export type Changes = { files: ChangedFile[]; total: number; truncated: boolean };

export type Comparison = {
  group: string;
  mission_id: string;
  message: string;
  mode: CompareMode;
  started_at: number;
  /** The mission whose answer joined the conversation, `null` while none did. */
  kept: string | null;
  /** At work: how many files of the kept result arrived in the project, `null` while none was kept. */
  applied?: number | null;
  /** At work: the copies are given up, nothing can be kept any more. */
  discarded?: boolean;
  candidates: Candidate[];
};

export const isOpen = ({ state }: Pick<Candidate, 'state'>): boolean => state === 'waiting' || state === 'writing';

const compareUrl = (missionId: string, rest = ''): string => `/api/ui/missions/${encodeURIComponent(missionId)}/compare${rest}`;
const groupUrl = (missionId: string, group: string): string => compareUrl(missionId, `/${encodeURIComponent(group)}`);
export const comparisonStreamUrl = (missionId: string, group: string): string => `${groupUrl(missionId, group)}/stream`;

/** A refusal of the daemon: its message is for the reader, its code says which one it is. */
export class CompareError extends Error {
  /** `files`: the ones it names, when it is about some of them. */
  constructor(message: string, readonly code: string | null, readonly files: readonly string[] = []) { super(message); }
}

/** `fetch`, its failure told in the reader's words: the browser's own are English and technical. */
async function ask(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new CompareError(t('skillForm.network'), null);
  }
}

/** The body of an answer, or a `CompareError`. */
async function read<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await ask(url, { cache: 'no-store', ...init });
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null);
    const files: unknown = (body as { files?: unknown } | null)?.files;
    throw new CompareError(
      apiErrorMessage(body, { status: res.status }), parseApiError(body)?.code ?? null,
      Array.isArray(files) ? files.filter((file): file is string => typeof file === 'string') : [],
    );
  }
  return await res.json() as T;
}

const send = <T>(url: string, body: object): Promise<T> => read(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export async function comparableBackends(missionId: string): Promise<string[]> {
  return (await read<{ backends: string[] }>(compareUrl(missionId))).backends;
}

/** Whether the models can do the work here: the providers that could, and why none may now (`null` when they can). */
export type WorkChoice = { backends: string[]; refusal: string | null };

/** Asked only by who opens the choice: git reads the whole project for it. `null`: a daemon that does not offer it. */
export async function workChoice(missionId: string): Promise<WorkChoice | null> {
  const { work } = await read<{ work?: { available: boolean; reason: unknown; backends: string[] } }>(`${compareUrl(missionId)}?work=1`);
  if (!work) return null;
  const refusal = work.available ? null
    // The daemon's own words name a provider, here there is none.
    : work.backends.length === 0 ? t('modelCompare.work.noProvider') : apiErrorMessage(work.reason);
  return { backends: work.backends, refusal };
}

export async function startComparison(
  missionId: string, message: string, models: readonly ModelPick[], mode: CompareMode,
): Promise<Comparison> {
  return send(compareUrl(missionId), { message, models, ...(mode === 'work' ? { mode } : {}) });
}

export const readComparison = (missionId: string, group: string): Promise<Comparison> => read(groupUrl(missionId, group));

/**
 * The request and the answer of `candidate` join the conversation, which goes on
 * with its model. At work, its files arrive in the project first: both, or neither.
 */
export function keepAnswer({ mission_id, group }: Pick<Comparison, 'mission_id' | 'group'>, candidate: string): Promise<Comparison> {
  return send(`${groupUrl(mission_id, group)}/keep`, { mission_id: candidate });
}

/** No work is kept: the models stop and every copy goes. What they wrote stays readable. */
export function discardCopies({ mission_id, group }: Pick<Comparison, 'mission_id' | 'group'>): Promise<Comparison> {
  return send(`${groupUrl(mission_id, group)}/discard`, {});
}

/** Where a kept answer comes from: the mark the daemon writes on its message. */
export type KeptFrom = { group: string; missionId: string };

export function readKeptFrom(raw: unknown): KeptFrom | undefined {
  const mark = raw as { group?: unknown; mission_id?: unknown } | null | undefined;
  return typeof mark?.group === 'string' && typeof mark.mission_id === 'string'
    ? { group: mark.group, missionId: mark.mission_id } : undefined;
}

/** The comparisons of a conversation, the oldest first. */
export async function readComparisons(missionId: string): Promise<Comparison[]> {
  const { groups } = await read<{ groups?: { group: string }[] }>(compareUrl(missionId));
  const all = await Promise.all((groups ?? []).map(({ group }) => readComparison(missionId, group).catch(() => null)));
  return all.filter((one): one is Comparison => one !== null).sort((a, b) => a.started_at - b.started_at);
}

/** What a kept result brought in the project: how many files, and which ones while this page still knows them. */
export type KeptWork = {
  count: number;
  changes: Changes | null;
  /** The model it comes from, and how many were compared. */
  from: Candidate;
  among: number;
};

/** The result of `candidate`, once kept; `null` when the models only answered. `changes`: the files read before. */
export function keptWork({ applied, candidates }: Comparison, candidate: string | null, changes: Changes | null): KeptWork | null {
  const from = candidates.find(({ mission_id }) => mission_id === candidate);
  // The list read before is the one that arrived, unless the count says otherwise.
  return from && typeof applied === 'number'
    ? { count: applied, changes: changes?.total === applied ? changes : null, from, among: candidates.length } : null;
}

export async function stopCandidate(missionId: string): Promise<void> {
  const res = await ask(`/api/ui/missions/${encodeURIComponent(missionId)}`, { method: 'DELETE' });
  // 404: it ended by itself meanwhile, which is what was asked.
  if (!res.ok && res.status !== 404) throw new Error(await responseErrorMessage(res));
}

/**
 * Where each comparison stands in the thread: before the first message, or cut,
 * that came after it (the key is its id), at the end without one (`null`). Only
 * there can an answer still be kept: anywhere else the daemon refuses it. One
 * whose place is in the older messages not shown yet comes with them.
 */
export function placeComparisons(
  comparisons: readonly Comparison[], shown: readonly { id: string; at?: number }[], moreBefore: boolean,
): Map<string | null, Comparison[]> {
  const places = new Map<string | null, Comparison[]>();
  const turns = shown.filter(({ at }) => at !== undefined);
  for (const comparison of comparisons) {
    const next = turns.find(({ at }) => at! > comparison.started_at);
    if (moreBefore && next && next === turns[0]) continue;
    const place = next?.id ?? null;
    places.set(place, [...(places.get(place) ?? []), comparison]);
  }
  return places;
}

type AssistantPayload = { parent_tool_use_id?: unknown; message?: { content?: unknown } } | null;

/** What a model wrote in its last turn, every step of it. Mirrors `answerText` in `compare-routes.ts`, which reads what is kept. */
export function answerText(events: readonly Pick<HistoryEvent, 'type' | 'payload'>[]): string {
  let texts: string[] = [];
  let over = false;
  for (const { type, payload } of events) {
    if (type === 'result') { over = true; continue; }
    const row = payload as AssistantPayload;
    if (type !== 'assistant' || row?.parent_tool_use_id) continue;
    // A turn that was played again leaves the error of the first try behind.
    if (over) { texts = []; over = false; }
    const blocks = Array.isArray(row?.message?.content) ? row.message.content as { type?: unknown; text?: unknown }[] : [];
    texts.push(blocks.flatMap((block) => (block?.type === 'text' && typeof block.text === 'string' ? [block.text] : [])).join('\n'));
  }
  return texts.filter((text) => text.trim()).join('\n\n');
}

/** A finished answer, from the whole journal of its mission. */
export async function readAnswer(missionId: string): Promise<string> {
  let events: HistoryEvent[] = [];
  let cursor = NO_HISTORY;
  do {
    const page: unknown = await read(historyPageUrl(missionId, cursor.oldestId));
    const older = parseHistoryEvents((page as { events?: unknown }).events);
    const next = cursorAfterPage(page, older, cursor);
    events = [...older, ...events];
    if (next.oldestId === cursor.oldestId) break;
    cursor = next;
  } while (cursor.hasMore);
  return answerText(events);
}

/** A model name without what only dates or sizes it: `gpt-6.1-2026-11-02`, `opus[1m]`. */
const bare = (slug: string): string => slug.replace(/\[[^\]]*\]$/, '').replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, '');

/**
 * Who answered, by the name people know. `asked` is set only when it is another
 * model than the one chosen: an alias (`opus`) and its version are the same one.
 */
export function candidateName(catalog: BackendCatalog, candidate: Candidate): { name: string; asked: string | null } {
  const { backend, model, answered_model: answered } = candidate;
  const account = catalog.backends.find((entry) => entry.id === backend)?.account?.name;
  const named = (slug: string): string => [pickLabel(catalog, { backend, model: slug }), account].filter(Boolean).join(' · ');
  if (!answered) return { name: named(model), asked: null };
  const alias = currentLlm(catalog, backend, answered).model;
  if (bare(answered) === bare(model) || alias === bare(model)) return { name: named(model), asked: null };
  const listed = [answered, bare(answered), alias].find((slug) => modelsFor(catalog, backend).some((one) => one.slug === slug));
  return { name: named(listed ?? answered), asked: pickLabel(catalog, { backend, model }) };
}
