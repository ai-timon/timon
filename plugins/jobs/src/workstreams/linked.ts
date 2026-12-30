/**
 * What the linked work tells right now, by the rules of `job_status`.
 *
 * `job_status` climbs to whoever asked, and so shows a whole conversation. A
 * link only goes down: a milestone tied to one task must not wait for
 * everything else its pilot has started.
 */
import type {
  PluginContext, PluginLineageMission as Mission, PluginLineagePage as Page, PluginLineageTask as Task,
} from '@timon-ai/sdk';
import { recentJobs, summarize } from '../jobs.js';
import { breathe, key } from '../work.js';
import type { ReadWork } from './progress.js';
import type { UnlinkedWork, WorkLink } from './types.js';

type Reading = Omit<ReadWork, 'link' | 'title'> & { title: string | null };
type Target = Pick<WorkLink, 'kind' | 'ref'>;

const LIMIT = 100;
/** Work with nothing under it to run, wait or block. */
const silent = (title: string | null, state: 'done' | 'unknown' = 'unknown', lastMovementAt: number | null = null): Reading =>
  ({ title, state, running: { tasks: 0, missions: 0 }, runningWork: [], waitingFor: [], blockers: [], lastMovementAt });

const OPENING_LENGTH = 200;
/** The first sentence or so of a brief, on one line and without its Markdown marks. Headings say little: any text comes before them. */
export function openingOf(brief: string | null | undefined): string | null {
  const lines = (brief ?? '').split('\n').map(line => line.trim()).filter(Boolean);
  const plain = (line: string) => line
    .replace(/^(?:#+|>|[-*+]|\d+[.)])\s+/, '').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
  const text = plain(lines.find(line => !line.startsWith('#') && plain(line)) ?? lines[0] ?? '');
  if (text.length <= OPENING_LENGTH) return text || null;
  const cut = text.slice(0, OPENING_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(' ') + 1 || undefined).trimEnd()}…`;
}

async function everyItem<T>(first: Page<T>, read: (after: string) => Promise<Page<T> | null | undefined>): Promise<T[]> {
  const items = [...first.items];
  for (let after = first.next; after;) {
    const page = await read(after);
    if (!page) break;
    items.push(...page.items);
    after = page.next;
  }
  return items;
}

/** The parts under one link, in the shape `summarize` reads. */
function gather(ctx: PluginContext) {
  const missions = new Map<string, Mission>();
  const tasks = new Map<string, Task>();
  const children = new Set<string>();
  const handovers = new Map<string, string>();
  const visited = new Set<string>();

  async function addTasks(rows: readonly Task[]): Promise<void> {
    for (const task of rows) {
      if (tasks.has(task.id)) continue;
      tasks.set(task.id, task);
      // A finished task speaks for its mission. An open one may have a question
      // or a delegation of its mission pending.
      if (task.missionId && task.status !== 'DONE') await addMission(task.missionId);
    }
  }

  async function addChain(id: string): Promise<Task | undefined> {
    await breathe();
    const page = await ctx.kanban.lineage(id, { limit: LIMIT });
    if (!page) return;
    await addTasks(await everyItem(page.chain, async chain =>
      (await ctx.kanban.lineage(id, { limit: LIMIT, after: { chain } }))?.chain));
    return page.task;
  }

  const seriesTasks = (id: string, first: Page<Task>) => everyItem(first, async series =>
    (await ctx.missions.lineage(id, { limit: LIMIT, after: { series } }))?.series?.tasks);

  async function addMission(id: string): Promise<Mission | undefined> {
    if (visited.has(id)) return missions.get(id);
    visited.add(id);
    await breathe();
    const page = await ctx.missions.lineage(id, { limit: LIMIT });
    if (!page) return;
    missions.set(id, page.mission);
    if (page.parent) children.add(id);
    if (page.mission.taskId && !tasks.has(page.mission.taskId)) await addChain(page.mission.taskId);
    const delegated = await everyItem(page.children, async after =>
      (await ctx.missions.lineage(id, { limit: LIMIT, after: { children: after } }))?.children);
    for (const child of delegated) await addMission(child.id);
    await addTasks(await everyItem(page.tasks, async after =>
      (await ctx.missions.lineage(id, { limit: LIMIT, after: { tasks: after } }))?.tasks));
    // The mission of a task also shows the series it belongs to: not its own work.
    const { series } = page;
    if (series && (series.id === id || series.pilot?.id === id)) await addTasks(await seriesTasks(id, series.tasks));
    return page.mission;
  }

  /** The tasks of the series, and what its pilot asks. */
  async function addSeries(id: string): Promise<Mission | undefined> {
    const page = await ctx.missions.lineage(id, { limit: LIMIT });
    const series = page?.series;
    if (!series || (series.id !== id && series.pilot?.id !== id)) return;
    const pilot = series.pilot ?? page.mission;
    for (const mission of [page.mission, pilot]) {
      missions.set(mission.id, mission);
      // The conversation goes on after the series, and the pilot reading this
      // is in a turn: neither says that the series is still at work.
      if (mission.id !== pilot.id || (mission.outcome !== 'blocked' && mission.outcome !== 'needs_decision')) {
        handovers.set(mission.id, series.id);
      }
    }
    await addTasks(await seriesTasks(id, series.tasks));
    return pilot;
  }

  return { missions, tasks, children, handovers, addChain, addMission, addSeries };
}

/** Reads each piece of work once per call of the service, whatever the number of links to it. */
export async function readLinkedWork(ctx: PluginContext) {
  const questions = await ctx.questions.list({ limit: 500 });
  const approvals = await ctx.approvals.list();
  // A lineage does not date the latest turn of an open conversation; this list does.
  const lastEvents = new Map<string, number>();
  for (const row of await ctx.missions.list({ status: 'running', limit: 200 })) {
    if (row && typeof row === 'object' && 'id' in row && typeof row.id === 'string'
      && 'last_event_at' in row && typeof row.last_event_at === 'number') lastEvents.set(row.id, row.last_event_at);
  }
  const movedAt = (part: Mission | Task) => part.kind === 'mission'
    ? Math.max(part.startedAt, part.endedAt ?? 0, lastEvents.get(part.id) ?? 0)
    : Math.max(part.createdAt, part.startedAt ?? 0, part.statusChangedAt ?? 0);

  async function readParts(kind: 'task' | 'mission' | 'series', ref: string): Promise<Reading | undefined> {
    const work = gather(ctx);
    const root = kind === 'task' ? await work.addChain(ref)
      : kind === 'mission' ? await work.addMission(ref) : await work.addSeries(ref);
    if (!root) return;
    const { children, handovers } = work;
    const parts = [...work.missions.values(), ...work.tasks.values()];
    const { state, title, actions, blockers } = summarize({ root, parts, series: [], handovers, children }, questions, approvals);
    const bySource = new Map(parts.map(part => [key(part), part]));
    const since = (source: string, id: string | undefined): number => {
      const card = id === undefined ? undefined
        : questions.find(question => question.id === id)?.createdAt ?? approvals.find(approval => approval.id === id)?.requestedAt;
      const part = bySource.get(source);
      return card ?? (part ? movedAt(part) : 0);
    };
    const waitingFor = actions.map(action => ({ ...action, at: since(action.source, action.id) })).sort((a, b) => a.at - b.at);
    const own = parts.filter(part => part.kind === 'task' || !handovers.has(part.id));
    const running = own.filter(part => part.kind === 'task' ? part.status === 'IN_PROGRESS' : part.working && !part.taskId);
    const tasks = running.filter(part => part.kind === 'task').length;
    const held = new Set(actions.map(action => action.source));
    const runningWork = await Promise.all(running.map(async part => {
      const mission = part.kind === 'mission' ? part : part.missionId ? work.missions.get(part.missionId) : undefined;
      return {
        source: key(part), title: part.title || part.agent, agent: part.agent, missionId: mission?.id ?? null,
        detail: part.kind === 'task' ? openingOf((await ctx.kanban.get(part.id))?.description) : null,
        live: !!mission?.working && !held.has(key(part)) && !held.has(key(mission)),
      };
    }));
    const movements = [...own.map(movedAt), ...waitingFor.map(item => item.at)];
    return {
      title,
      state: state === 'no_conclusion' ? 'unknown' : state,
      running: { tasks, missions: running.length - tasks },
      runningWork,
      waitingFor,
      blockers: blockers.map(({ source, title: name, reason, at }) => ({ source, title: name, reason, at })),
      lastMovementAt: movements.length ? Math.max(...movements) : null,
    };
  }

  /** `undefined` when the account cannot see the work, or when it is gone. */
  async function readTarget({ kind, ref }: Target): Promise<Reading | undefined> {
    if (kind === 'pull_request') return silent(null);
    if (kind === 'todo') {
      const id = Number(ref);
      const todo = Number.isSafeInteger(id) ? await ctx.kanban.todos.get(id) : undefined;
      if (!todo) return;
      if (todo.status === 'done' || todo.progress === 'done') return silent(todo.text, 'done', todo.done_at ?? todo.updated_at);
      const work = todo.promoted_task_id ? await readParts('task', todo.promoted_task_id) : undefined;
      if (!work) return silent(todo.text, 'unknown', todo.updated_at);
      // The idea says when it is finished: its task may cover only a part of it.
      return {
        ...work, title: todo.text, state: work.state === 'done' ? 'unknown' : work.state,
        lastMovementAt: Math.max(todo.updated_at, work.lastMovementAt ?? 0),
      };
    }
    if (kind === 'task') {
      // The image of a ticket kept elsewhere: nothing ever runs it.
      const card = await ctx.kanban.get(ref);
      if (card?.mirror) return silent(card.title, card.status === 'DONE' ? 'done' : 'unknown', card.updated_at);
    }
    return readParts(kind, ref);
  }

  const readings = new Map<string, Promise<Reading | undefined>>();
  const read = (target: Target): Promise<Reading | undefined> => {
    const id = `${target.kind}:${target.ref}`;
    const known = readings.get(id) ?? readTarget(target);
    readings.set(id, known);
    return known;
  };

  return {
    async exists(target: Target): Promise<boolean> {
      return await read(target) !== undefined;
    },

    async work(link: WorkLink): Promise<ReadWork> {
      const reading = await read(link) ?? silent(null);
      return { link, ...reading, title: reading.title ?? link.label ?? link.ref };
    },

    /** Recent jobs with no part among `links`. */
    async unlinked(links: readonly Target[], project: string | undefined): Promise<UnlinkedWork[]> {
      const linked = new Set<string>();
      for (const { kind, ref } of links) {
        linked.add(`${kind}:${ref}`);
        const id = kind === 'todo' ? Number(ref) : NaN;
        const task = Number.isSafeInteger(id) ? (await ctx.kanban.todos.get(id))?.promoted_task_id : null;
        if (task) linked.add(`task:${task}`);
      }
      const jobs = await recentJobs(ctx, questions, approvals, ({ parts, series }) =>
        (!project || parts.some(part => part.project === project))
        && !parts.some(part => linked.has(key(part))) && !series.some(id => linked.has(`series:${id}`)));
      return jobs.map(({ id, title, projects, state }) => ({ id, title, projects, state }));
    },
  };
}

export type LinkedWorkReader = Awaited<ReturnType<typeof readLinkedWork>>;
