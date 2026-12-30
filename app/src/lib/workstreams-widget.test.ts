/**
 * The Workstreams card (`plugins/jobs`), mounted for real from its sources: a
 * ring with its milestones for each active workstream, the missions at work by
 * their title only and the app's running dots for those that run, the rest
 * folded in one row, the project filter.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ComponentType } from 'react';
import type * as Model from '../../../plugins/jobs/src/workstreams/widget-model';
import type { RunningWork, WorkstreamOverview, WorkstreamSummary } from '../../../plugins/jobs/src/workstreams/types';
import { packagePart } from '@/lib/package-client-test-dom';

type Part = typeof Model & { workstreamsWidget(ctx: unknown): ComponentType<Record<string, unknown>> };

const running = (id: string, extra: Partial<RunningWork> = {}): RunningWork => ({
  source: `task:${id}`, title: `Task ${id}`, agent: 'web.coder', missionId: `m-${id}`, live: true, ...extra,
});
function workstream(id: string, extra: Partial<WorkstreamSummary> = {}, runningWork: RunningWork[] = []): WorkstreamSummary {
  return {
    id, ownerUserId: 'ada', project: 'web', title: `Goal ${id}`, doneWhen: 'Online', state: 'active', rank: 0, nextAction: null, waitingOn: null,
    pilotAgent: null, lastMissionId: null, deliveryProposedAt: null, deliveryNote: null, createdAt: 0, updatedAt: 0, closedAt: null,
    progress: { percent: 14, validated: 1, total: 5, readyMilestoneIds: [] },
    activity: {
      state: runningWork.length ? 'working' : 'idle', running: { tasks: runningWork.length, missions: 0 }, runningWork,
      waitingFor: [], blockers: [], lastMovementAt: null,
    },
    ...extra,
  };
}
const overview = (workstreams: WorkstreamSummary[], unlinked: WorkstreamOverview['unlinked'] = []): WorkstreamOverview =>
  ({ workstreams, active: { count: 1, limit: 5 }, unlinked });

type Card = {
  host: HTMLElement;
  text: () => string;
  button: (name: RegExp) => HTMLElement;
  click: (el: Element) => Promise<void>;
  send: (kind: string, event: unknown) => void;
  reads: () => number;
  part: Part;
};

/** The marks of activity: the dots of the Tasks card, and no animation of the card's own. A count of the kit fades in once, which is not one. */
const moving = (host: HTMLElement) => {
  assert.equal(Array.from(host.querySelectorAll('*')).filter((el) => /animate-(\[|pulse|ping|spin|bounce)/.test(el.getAttribute('class') ?? '')).length, 0);
  return Array.from(host.querySelectorAll('.timon-running'));
};
const listOf = (toggle: HTMLElement): HTMLElement => {
  const list = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
  assert.ok(list);
  return list;
};

async function mount(data: WorkstreamOverview, run: (card: Card) => Promise<void>) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  install('window', dom.window);
  install('self', dom.window);
  for (const key of ['document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'SVGElement', 'DocumentFragment', 'MutationObserver',
    'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'getComputedStyle', 'localStorage']) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  install('fetch', async (input: string) => String(input) === '/api/ui/projects'
    ? Response.json({ projects: [{ slug: 'web', name: 'Website' }, { slug: 'app', name: 'Mobile app' }] })
    : Response.json({ error: 'not_found' }, { status: 404 }));
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const part = await packagePart<Part>('jobs', ['workstreams/widget.tsx', 'workstreams/widget-model.ts']);
  const handlers = new Map<string, (event: unknown) => void>();
  let reads = 0;
  const Widget = part.workstreamsWidget({
    api: async (path: string) => { if (path === 'workstreams') reads += 1; return Response.json(path === 'workstreams' ? data : { ...data.workstreams[0], milestones: [], work: [] }); },
    realtime: { subscribe: () => () => {} },
    events: { subscribe: (kind: string, handler: (event: unknown) => void) => { handlers.set(kind, handler); return () => {}; } },
  });
  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host);
  const settle = () => React.act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  try {
    await React.act(async () => { root.render(React.createElement(Widget, { handle: null })); });
    await settle();
    await run({
      host, part,
      text: () => host.textContent ?? '',
      button: (name) => {
        const found = Array.from(host.querySelectorAll<HTMLElement>('button')).find((el) => name.test(el.getAttribute('aria-label') ?? el.textContent ?? ''));
        assert.ok(found, `no button ${name}`);
        return found;
      },
      click: async (el) => {
        await React.act(async () => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
        await settle();
      },
      send: (kind, event) => { handlers.get(kind)?.(event); },
      reads: () => reads,
    });
  } finally {
    await React.act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, was] of saved) if (was) Object.defineProperty(globalThis, key, was); else Reflect.deleteProperty(globalThis, key);
  }
}

test('an active workstream shows its progress, and its missions by their title only once unfolded', async () => {
  // An older daemon still sends the opening of the brief: it never reaches the screen.
  const briefed = { detail: 'Owner bug report, project views:' } as Partial<RunningWork>;
  const work = [running('1', briefed), running('2', { live: false }), running('3', { source: 'mission:m-3' })];
  await mount(overview([workstream('a', { nextAction: 'Test the build' }, work)]), async ({ host, text, button, click }) => {
    assert.match(text(), /No decision to make/);
    assert.match(text(), /14%/);
    assert.match(host.querySelector('[title="1/5 milestones"]')?.textContent ?? '', /1\/5/);
    assert.match(text(), /Test the build/);
    const toggle = button(/^3 active missions · Goal a$/);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.match(toggle.textContent!, /3 active missions/);
    assert.equal(moving(toggle).length, 1);
    await click(toggle);
    // The same button folds it back, still named, but the count left the screen for the titles.
    assert.equal(button(/^3 active missions · Goal a$/), toggle);
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.doesNotMatch(text(), /active missions/);
    const rows = Array.from(listOf(toggle).querySelectorAll('li'));
    assert.deepEqual(rows.map((row) => row.textContent), ['Task 1', 'Task 2', 'Task 3']);
    assert.deepEqual(rows.map((row) => moving(row).length), [1, 0, 1]);
    assert.ok(rows[1]!.querySelector('[aria-label="Waiting"]'));
    assert.deepEqual(rows.map((row) => row.querySelector('a')?.getAttribute('href')), ['/chat?task=1', '/chat?task=2', '/chat?mission=m-3']);
    await click(toggle);
    assert.match(text(), /3 active missions/);
  });
});

test('nothing moves when no mission runs', async () => {
  await mount(overview([workstream('a', {}, [running('1', { live: false })]), workstream('b')]), async ({ host, button }) => {
    button(/^1 active mission · Goal a$/);
    assert.equal(moving(host).length, 0);
    assert.equal(Array.from(host.querySelectorAll('button')).filter((el) => /active mission/.test(el.textContent ?? '')).length, 1);
  });
});

test('the line of a workstream unfolds its detail, and the whole of what comes next', async () => {
  await mount(overview([workstream('a', { nextAction: 'Test the build' })]), async ({ host, text, button, click }) => {
    const next = () => Array.from(host.querySelectorAll('span')).find((el) => el.textContent === 'Test the build' && !el.children.length)!;
    assert.match(next().className, /line-clamp-2/);
    await click(button(/Goal a/));
    assert.match(text(), /Finished when/);
    assert.doesNotMatch(next().className, /line-clamp/);
  });
});

test('past four, what waits for the person is a button away', async () => {
  const waitingFor = Array.from({ length: 6 }, (_, i) => ({ source: `mission:w${i}`, title: `Ask ${i}`, kind: 'question' as const, id: `q${i}`, at: i }));
  const item = workstream('a');
  await mount(overview([{ ...item, activity: { ...item.activity, waitingFor } }]), async ({ text, button, click }) => {
    assert.match(text(), /Your turn6/);
    assert.match(text(), /Ask 3/);
    assert.doesNotMatch(text(), /Ask 4/);
    await click(button(/^Show 2 more$/));
    assert.match(text(), /Ask 5/);
  });
});

test('a delivery to confirm opens its workstream, even in a fold', async () => {
  await mount(overview([workstream('q', { state: 'queued', deliveryProposedAt: 1 })]), async ({ text, button, click }) => {
    await click(button(/^Goal qDelivery to confirm$/));
    assert.equal(button(/^Up next/).getAttribute('aria-expanded'), 'true');
    assert.match(text(), /Finished when/);
  });
});

test('the rest is folded by state, and the finished ones past four are a button away', async () => {
  const finished = Array.from({ length: 6 }, (_, i) => workstream(`f${i}`, { state: 'delivered', closedAt: Date.UTC(2026, 11, 30) }));
  const unlinked = [
    { id: 'task:b', title: 'Stuck work', projects: ['web'], state: 'blocked' }, { id: 'task:w', title: 'Loose work', projects: ['web'], state: 'working' },
    { id: 'task:d', title: 'Old work', projects: ['web'], state: 'done' },
  ];
  await mount(overview([workstream('q', { state: 'queued' }), ...finished], unlinked), async ({ text, button, click }) => {
    assert.doesNotMatch(text(), /Goal q|Stuck work|Loose work|Old work|Goal f/);
    const unfold = async (name: RegExp) => { const toggle = button(name); await click(toggle); return listOf(toggle).textContent ?? ''; };
    assert.match(await unfold(/^Up next1$/), /Goal q/);
    assert.match(await unfold(/^Blocked outside workstreams1$/), /Stuck work/);
    assert.match(await unfold(/^In progress outside workstreams1$/), /Loose work/);
    assert.match(await unfold(/^Finished this week6$/), /Goal f3/);
    assert.doesNotMatch(text(), /Old work|Stuck work|Goal f4/);
    await click(button(/^Show 2 more$/));
    assert.match(text(), /Goal f5/);
    await click(button(/^Show less$/));
    assert.doesNotMatch(text(), /Goal f5/);
  });
});

test('the filter keeps one project, whose name is then not repeated', async () => {
  await mount(overview([workstream('a'), workstream('b', { project: 'app' })]), async ({ host, text, click }) => {
    assert.match(text(), /Goal aWebsite/);
    await click(host.querySelector('[role="combobox"]')!);
    await click(Array.from(document.querySelectorAll('[role="option"]')).find((el) => el.textContent === 'Website')!);
    assert.match(text(), /Goal a/);
    assert.doesNotMatch(text(), /Goal aWebsite|Goal b/);
  });
});

test('only the end of a mission on screen asks for a new reading', async () => {
  const data = overview([workstream('a', {}, [running('1')])]);
  await mount(data, async ({ part, send, reads }) => {
    assert.equal(part.touchesRunning(data, { missionId: 'm-1' }), true);
    for (const event of [{ missionId: 'other' }, {}, null]) assert.equal(part.touchesRunning(data, event), false);
    assert.equal(part.touchesRunning(null, { missionId: 'm-1' }), false);
    const timers: number[] = [];
    const { setTimeout: real } = window;
    window.setTimeout = ((_run: () => void, ms: number) => timers.push(ms)) as unknown as typeof window.setTimeout;
    try {
      send('turn_complete', { missionId: 'other' });
      assert.deepEqual(timers, []);
      send('turn_complete', { missionId: 'm-1' });
      assert.equal(timers.length, 1);
    } finally { window.setTimeout = real; }
    assert.equal(reads(), 1);
  });
});
