/** What the card shows, worked out of the overview. Pure: no React, no network. */
import type { UnlinkedWork, WaitingItem, WorkstreamOverview, WorkstreamSummary } from './types.js';

/** One line of "Your turn". A proposed delivery opens its workstream, the rest its conversation. */
export type Turn = {
  key: string;
  title: string;
  kind: WaitingItem['kind'] | 'delivery';
  /** Title of the workstream, absent for work linked to none. */
  workstream: string | null;
  target: { workstreamId: string } | { source: string };
  at: number | null;
};

export type Sections = {
  turns: Turn[];
  active: WorkstreamSummary[];
  queued: WorkstreamSummary[];
  unlinked: UnlinkedWork[];
  finished: WorkstreamSummary[];
};

export function projectsOf({ workstreams, unlinked }: WorkstreamOverview): string[] {
  const slugs = new Set(unlinked.flatMap(work => work.projects));
  for (const { project } of workstreams) if (project) slugs.add(project);
  return [...slugs].sort();
}

/** Oldest first. What has no known date comes last, in the order it was read. */
function byAge(a: Turn, b: Turn): number {
  return (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER);
}

export function sectionsOf(overview: WorkstreamOverview, project: string | null): Sections {
  const workstreams = overview.workstreams.filter(item => !project || item.project === project);
  const unlinked = overview.unlinked.filter(item => !project || item.projects.includes(project));
  const open = workstreams.filter(item => item.state === 'active' || item.state === 'queued');

  // Keyed: the same work may be linked to several workstreams.
  const turns = new Map<string, Turn>();
  const add = (turn: Turn) => { if (!turns.has(turn.key)) turns.set(turn.key, turn); };
  for (const item of open) {
    if (item.deliveryProposedAt !== null) {
      add({ key: `delivery:${item.id}`, title: item.title, kind: 'delivery', workstream: null, target: { workstreamId: item.id }, at: item.deliveryProposedAt });
    }
    for (const waiting of item.activity.waitingFor) {
      add({
        key: `${waiting.source}:${waiting.kind}:${waiting.id ?? ''}`, title: waiting.title, kind: waiting.kind, workstream: item.title,
        // A waiting item carries no date of its own: the last movement of its
        // workstream is the closest one, since the work stops to wait.
        target: { source: waiting.source }, at: item.activity.lastMovementAt,
      });
    }
  }
  for (const work of unlinked) {
    if (work.state === 'waiting') add({ key: work.id, title: work.title, kind: 'decision', workstream: null, target: { source: work.id }, at: null });
  }

  return {
    turns: [...turns.values()].sort(byAge),
    active: workstreams.filter(item => item.state === 'active'),
    queued: workstreams.filter(item => item.state === 'queued'),
    // What is over, or a conversation left there, asks for nothing here.
    unlinked: unlinked.filter(work => work.state === 'working' || work.state === 'blocked'),
    finished: workstreams.filter(item => item.state === 'delivered'),
  };
}

/** The chat finds the agent by itself: the mission's owner, or the one the task is assigned to. */
export function sourceHref(source: string): string {
  const separator = source.indexOf(':');
  const param = source.slice(0, separator) === 'task' ? 'task' : 'mission';
  return `/chat?${param}=${encodeURIComponent(source.slice(separator + 1))}`;
}
