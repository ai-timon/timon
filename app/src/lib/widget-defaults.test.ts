import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeWorkspaceWidgets, rebuildColumn, workspaceWidgets } from '../components/widget-host/widget-defaults';
import { moveWidget, removeWidget, type WidgetConstraints, type WidgetLayout } from '../components/widget-host/widget-layout';
import { MAIN_AGENT_WIDGET_ID } from './main-agent-card';
import { ADD_WIDGET_IDS, isAddWidgetPlaceholder } from '../components/widget-host/add-widget';

/** A catalogue wider than what the starters place: what is NOT shipped on a
 *  view must land in the palette, not on the board. */
const ids = [
  MAIN_AGENT_WIDGET_ID,
  'plugin:@timon/agents:notifications', 'plugin:kanban:tasks', 'plugin:@timon/ui-layout:clock',
  'plugin:@timon/missions:Missions', 'plugin:workflows:trace', 'plugin:files-widget:Files',
  'plugin:kanban:project-todo', 'plugin:kanban:todo',
  'plugin:git:branches', 'plugin:git:graph', 'plugin:git:publish',
  'plugin:kanban:pull-requests', 'plugin:kanban:landings', 'plugin:github-issues:issues',
  ...ADD_WIDGET_IDS,
  'plugin:docker-supervision:docker', 'plugin:skills-widget:skills', 'plugin:mcp-widget:mcp',
  'plugin:projects:overview', 'plugin:@timon/agents:team',
  'plugin:jobs:workstreams', 'plugin:@timon/missions:recent',
];
const constraints: WidgetConstraints[] = ids.map(id => ({ id, defaultHeight: 260, minHeight: 76, defaultZone: 'gauche', defaultRank: 0 }));

/** A `/chat` row as it was stored while a fresh chat opened on the Git stack and Docker. */
const GIT_TABS = [
  'plugin:git:branches', 'plugin:git:graph', 'plugin:git:publish',
  'plugin:kanban:pull-requests', 'plugin:kanban:landings', 'plugin:github-issues:issues',
];
const formerChat = (): WidgetLayout[] => {
  const placed: WidgetLayout[] = [
    { id: 'plugin:@timon/missions:Missions', rail: 'chat.left.widget', rang: 0, hauteur: 300, heightMode: 'fill', fillPercent: 50 },
    { id: 'plugin:files-widget:Files', rail: 'chat.left.widget', rang: 1, hauteur: 300, heightMode: 'fill', fillPercent: 50 },
    ...GIT_TABS.map((id, i): WidgetLayout => ({
      id, rail: 'chat.right.widget', rang: i, hauteur: 320, heightMode: 'fill', fillPercent: 66, group: 'stack:git', ...(i === 0 ? { activeTab: true } : {}),
    })),
    { id: 'plugin:docker-supervision:docker', rail: 'chat.right.widget', rang: 6, hauteur: 260, heightMode: 'fill', fillPercent: 34 },
  ];
  const shown = new Set(placed.map(w => w.id));
  return [...placed, ...ids.filter(id => !shown.has(id)).map((id, i): WidgetLayout => ({ id, rail: 'gauche', rang: i, hauteur: 260, removed: true }))];
};

test('a fresh install opens on the arrangement the product ships (31/12/2026)', () => {
  const [add, add2] = ADD_WIDGET_IDS;
  const cockpit = mergeWorkspaceWidgets(null, constraints, '/').filter(w => !w.removed);
  const column = (cards: typeof cockpit, rail: string) => cards.filter(w => w.rail === rail).sort((a, b) => a.rang - b.rang);
  const byRail = (rail: string) => column(cockpit, rail).map(w => w.id);
  const shares = (cards: typeof cockpit, rail: string) => column(cards, rail).map(w => w.fillPercent);
  // The main agent's chat comes first: it is what a phone, or a window too
  // small for the grid, opens on.
  assert.deepEqual(byRail('gauche'), [MAIN_AGENT_WIDGET_ID]);
  assert.equal(column(cockpit, 'gauche')[0]!.heightMode, 'fill');
  assert.deepEqual(byRail('centre'), ['plugin:jobs:workstreams', 'plugin:@timon/missions:recent']);
  assert.deepEqual(shares(cockpit, 'centre'), [60, 40]);
  assert.deepEqual(byRail('droite'), ['plugin:@timon/ui-layout:clock', 'plugin:@timon/agents:notifications', 'plugin:kanban:tasks']);
  assert.deepEqual(shares(cockpit, 'droite'), [undefined, 42, 42]);
  const clock = column(cockpit, 'droite')[0]!;
  assert.deepEqual([clock.heightMode, clock.hauteur], [undefined, 140], 'the clock keeps its compact height');
  assert.ok(cockpit.every(w => w.borderless && w.transparent), 'the cards sit on the background rather than in boxes');

  const chat = mergeWorkspaceWidgets(null, constraints, '/chat').filter(w => !w.removed);
  const short = (rail: string) => column(chat, rail).map(w => w.id.split(':').at(-1));
  assert.deepEqual(short('chat.left.widget'), ['Missions']);
  assert.deepEqual(short('chat.right.widget'), ['Files', 'project-todo']);
  const right = column(chat, 'chat.right.widget');
  assert.ok(right[0]!.group && right[0]!.group === right[1]!.group, 'one card, two tabs');
  assert.deepEqual(right.map(w => w.activeTab === true), [true, false], 'Files in front');

  const canvas = mergeWorkspaceWidgets(null, constraints, '/agents').filter(w => !w.removed);
  assert.deepEqual(canvas.map(w => [w.rail, w.id]).sort(), [['agents.left.widget', add], ['agents.right.widget', add2]].sort(),
    'the agents canvas starts bare: a placeholder per column');
  assert.ok(canvas.every(w => w.heightMode !== 'fill'), 'alone in its column, a placeholder keeps its own height');

  // Nothing shipped places these, on any view.
  for (const gone of ['trace', 'skills', 'mcp', 'docker', 'git:', 'kanban:todo']) {
    assert.ok([...cockpit, ...chat, ...canvas].every(w => !w.id.includes(gone)), gone);
  }
  assert.ok(chat.every(w => w.id !== MAIN_AGENT_WIDGET_ID));
});

test('saved placements survive and new plugins stay in the palette', () => {
  const saved = [{ id: constraints[0]!.id, rail: 'droite', rang: 0, hauteur: 420, transparent: true, untitled: true }];
  const result = mergeWorkspaceWidgets(saved, constraints, '/');
  assert.deepEqual(result.find(w => w.id === saved[0]!.id), saved[0]);
  assert.ok(result.filter(w => w.id !== saved[0]!.id).every(w => w.removed));
  assert.ok(mergeWorkspaceWidgets([], constraints, '/').every(w => w.removed));
});

test('a layout saved with the removed video card loads without it, its neighbours in place', () => {
  const docker = 'plugin:docker-supervision:docker';
  const skills = 'plugin:skills-widget:skills';
  for (const video of ['plugin:video-factory:video', 'plugin:@timon/video-factory:video']) {
    const saved = [
      { id: docker, rail: 'chat.right.widget', rang: 0, hauteur: 200, group: 'stack:mine:1' },
      { id: video, rail: 'chat.right.widget', rang: 1, hauteur: 240, group: 'stack:mine:1', activeTab: true },
      { id: skills, rail: 'chat.right.widget', rang: 2, hauteur: 300 },
    ];
    const merged = mergeWorkspaceWidgets(saved, constraints, '/chat');
    assert.ok(merged.every(w => w.id !== video), video);
    const right = merged.filter(w => !w.removed && w.rail === 'chat.right.widget').sort((a, b) => a.rang - b.rang);
    assert.deepEqual(right.map(w => [w.id, w.hauteur]), [[docker, 200], [skills, 300]]);
  }
});

test('a starter never places a widget this install does not have', () => {
  // The arrangements name plugins a person may have switched off, and one that
  // ships so (`jobs`): what is absent from the catalogue is absent from the board.
  const without = (...gone: string[]) => constraints.filter(c => !gone.includes(c.id));
  const shown = (catalog: WidgetConstraints[], view: string, rail: string) =>
    mergeWorkspaceWidgets(null, catalog, view).filter(w => !w.removed && w.rail === rail).map(w => w.id);
  assert.deepEqual(shown(without('plugin:jobs:workstreams'), '/', 'centre'), ['plugin:@timon/missions:recent']);
  assert.deepEqual(shown(without('plugin:kanban:project-todo'), '/chat', 'chat.right.widget'), ['plugin:files-widget:Files']);
  assert.deepEqual(shown(without('plugin:files-widget:Files'), '/chat', 'chat.right.widget'), ['plugin:kanban:project-todo']);
});

test('a layout stored on the former arrangement is read as it was left', () => {
  const chat = formerChat();
  const places = (layout: WidgetLayout[]) => layout.filter(w => !w.removed).map(w => [w.id, w.rail, w.group, w.fillPercent]).sort();
  assert.deepEqual(places(mergeWorkspaceWidgets(chat, constraints, '/chat')), places(chat));
  // The same chat laid out on another view: the TO DO, stored as never placed, stays away.
  assert.deepEqual(places(mergeWorkspaceWidgets(chat, constraints, '/kanban', true)), places(chat));
  // A card this row never named does not join the stack the person built around Files.
  const todo = 'plugin:kanban:project-todo';
  const stacked = chat.filter(w => w.id !== todo).map(w => (w.id.endsWith(':Files') || w.id.endsWith(':Missions') ? { ...w, group: 'stack:mine:1' } : w));
  assert.equal(mergeWorkspaceWidgets(stacked, constraints, '/chat').find(w => w.id === todo)?.removed, true);
  // A chat whose cards were all taken out stays bare.
  const bare = chat.map(w => ({ ...w, removed: true }));
  assert.ok(mergeWorkspaceWidgets(bare, constraints, '/kanban', true).every(w => w.removed));
});

test('a scope that has not answered yet paints nothing, an answered empty one paints the starters', () => {
  // Before the read lands, `raw` is `null` and so is a stored "nothing": only
  // `known` tells them apart, and only the second one deserves the starters.
  assert.deepEqual(workspaceWidgets(null, false, constraints, '/'), []);
  assert.deepEqual(workspaceWidgets([{ id: constraints[0]!.id, rail: 'droite', rang: 0, hauteur: 420 }], false, constraints, '/'), []);
  const fresh = workspaceWidgets(null, true, constraints, '/').filter(w => !w.removed);
  assert.equal(fresh.length, 6, 'the main agent, the workstreams, the recent missions, the clock, the notifications and the tasks');
  const stored = workspaceWidgets([{ id: constraints[0]!.id, rail: 'droite', rang: 0, hauteur: 420 }], true, constraints, '/');
  assert.equal(stored.find(w => w.id === constraints[0]!.id)?.hauteur, 420);
});

test('a widget placed by default lands in its zone on every view, stored layout or not', () => {
  const bell = 'plugin:@timon/notifications:bell';
  const withBell: WidgetConstraints[] = [
    ...constraints,
    { id: bell, defaultHeight: 320, minHeight: 160, defaultZone: 'topbar.widget', defaultRank: 99, placedByDefault: true },
  ];
  // A view with a stored layout that predates the widget: it must not vanish
  // from the bar into the palette.
  const saved = [{ id: constraints[0]!.id, rail: 'droite', rang: 0, hauteur: 420 }];
  for (const [raw, view] of [[saved, '/'], [null, '/'], [null, '/kanban'], [[], '/chat']] as const) {
    const placed = mergeWorkspaceWidgets(raw, withBell, view).find(w => w.id === bell);
    assert.equal(placed?.rail, 'topbar.widget', `placed on ${view} (${raw === null ? 'nothing stored' : 'stored'})`);
    assert.ok(!placed?.removed);
  }
  // Its removal is the user's, and sticks.
  const removed = [...saved, { id: bell, rail: 'topbar.widget', rang: 0, hauteur: 320, removed: true }];
  assert.equal(mergeWorkspaceWidgets(removed, withBell, '/').find(w => w.id === bell)?.removed, true);
  // So does a move into a rail.
  const moved = [...saved, { id: bell, rail: 'sidebar.left.widget', rang: 0, hauteur: 320 }];
  assert.equal(mergeWorkspaceWidgets(moved, withBell, '/').find(w => w.id === bell)?.rail, 'sidebar.left.widget');
});

test('a renamed widget takes over the place its former id had on screen', () => {
  const bell = 'plugin:@timon/notifications:bell';
  const inbox = 'plugin:@timon/notifications:inbox';
  const withBell: WidgetConstraints[] = [
    ...constraints,
    { id: bell, defaultHeight: 320, minHeight: 160, defaultZone: 'topbar.widget', defaultRank: 99, placedByDefault: true, formerIds: [inbox] },
  ];
  const placedInbox = [{ id: inbox, rail: 'sidebar.left.widget', rang: 0, hauteur: 300, borderless: true }];
  const inherited = mergeWorkspaceWidgets(placedInbox, withBell, '/').find(w => w.id === bell);
  assert.equal(inherited?.rail, 'sidebar.left.widget');
  assert.equal(inherited?.hauteur, 300);
  assert.equal(inherited?.borderless, true);
  // A former id the user had put away hands nothing down: the widget goes to
  // its default zone, like for anyone.
  const removedInbox = [{ ...placedInbox[0]!, removed: true }];
  assert.equal(mergeWorkspaceWidgets(removedInbox, withBell, '/').find(w => w.id === bell)?.rail, 'topbar.widget');
});

test('a chat opened on another view starts from the places of /chat, then keeps its own (Q14)', () => {
  // A view whose row exists: every card it did not place is stored taken out.
  const kanban = mergeWorkspaceWidgets(null, constraints, '/kanban');
  const stored = kanban.filter(w => w.id !== 'plugin:kanban:project-todo');
  // No chat zone mounted: nothing changes, nothing chat-like is claimed.
  const without = mergeWorkspaceWidgets(stored, constraints, '/kanban');
  assert.ok(without.filter(w => w.rail.startsWith('chat.')).every(w => w.removed), 'no chat places without a chat');

  const withChat = mergeWorkspaceWidgets(stored, constraints, '/kanban', true).filter(w => !w.removed);
  assert.deepEqual(withChat.filter(w => w.rail === 'chat.left.widget').map(w => w.id.split(':').at(-1)),
    ['Missions'], 'stored as taken out by default: placed like on /chat');
  assert.deepEqual(withChat.filter(w => w.rail === 'chat.right.widget').map(w => w.id.split(':').at(-1)).sort(),
    ['Files', 'project-todo'], 'absent from the row: placed too');
});

test('a card removed from a chat column of a view stays removed there (Q14)', () => {
  const kanban = mergeWorkspaceWidgets(null, constraints, '/kanban', true);
  const removed = kanban.map(w => (w.id === 'plugin:kanban:project-todo' ? { ...w, removed: true } : w));
  assert.equal(removed.find(w => w.id === 'plugin:kanban:project-todo')!.rail, 'chat.right.widget');
  const again = mergeWorkspaceWidgets(removed, constraints, '/kanban', true);
  assert.equal(again.find(w => w.id === 'plugin:kanban:project-todo')!.removed, true);
  // A card the view shows elsewhere is not moved: one card, one place.
  const elsewhere = removed.map(w => (w.id === 'plugin:files-widget:Files' ? { ...w, rail: 'gauche', removed: undefined } : w));
  assert.equal(mergeWorkspaceWidgets(elsewhere, constraints, '/kanban', true).find(w => w.id === 'plugin:files-widget:Files')!.rail, 'gauche');
});

test('/chat keeps its own rule: a stored row is not re-seeded', () => {
  const stored = mergeWorkspaceWidgets(null, constraints, '/chat').map(w => (w.rail.startsWith('chat.') ? { ...w, rail: 'gauche', removed: true } : w));
  const merged = mergeWorkspaceWidgets(stored, constraints, '/chat', true);
  assert.ok(merged.filter(w => w.id === 'plugin:files-widget:Files').every(w => w.removed));
});

test('the Skills and MCP cards take over their places and their tab stack under @timon/agents (TODO #357)', () => {
  const skills = 'plugin:skills-widget:skills';
  const mcp = 'plugin:mcp-widget:mcp';
  const stack = 'stack:chat.right.skills:1';
  const stored = [
    { id: 'plugin:@timon/agents:skills', rail: 'chat.right.widget', rang: 1, hauteur: 300, group: stack },
    { id: 'plugin:@timon/agents:mcp', rail: 'chat.right.widget', rang: 2, hauteur: 300, group: stack, activeTab: true },
  ];
  const renamed: WidgetConstraints[] = [
    { id: skills, defaultHeight: 260, minHeight: 140, defaultZone: 'gauche', defaultRank: 0, formerIds: ['plugin:@timon/skills-widget:skills', 'plugin:@timon/agents:skills'] },
    { id: mcp, defaultHeight: 220, minHeight: 120, defaultZone: 'gauche', defaultRank: 0, formerIds: ['plugin:@timon/mcp-widget:mcp', 'plugin:@timon/agents:mcp'] },
  ];
  const merged = mergeWorkspaceWidgets(stored, renamed, '/chat', true);
  const s = merged.find(w => w.id === skills)!;
  const m = merged.find(w => w.id === mcp)!;
  assert.equal(s.rail, 'chat.right.widget');
  assert.equal(m.rail, 'chat.right.widget');
  assert.equal(s.group, stack);
  assert.equal(m.group, stack);
  assert.ok(m.activeTab && !s.activeTab, 'MCP stays the tab shown');
  assert.ok(!s.removed && !m.removed);
});

test('TODO #278: the Git widgets take over the place of the former publication card, else of the Git panel', () => {
  const former = ['plugin:@timon/git:repository', 'plugin:@timon/git:git-remote', 'plugin:@timon/git:Git'];
  const parts = ['plugin:git:branches', 'plugin:git:graph', 'plugin:git:publish'];
  const withFormer = constraints.map(c => parts.includes(c.id) ? { ...c, formerIds: former } : c);
  const both = [
    { id: 'plugin:@timon/git:Git', rail: 'chat.left.widget', rang: 3, hauteur: 300 },
    { id: 'plugin:@timon/git:git-remote', rail: 'chat.right.widget', rang: 1, hauteur: 250 },
  ];
  const a = mergeWorkspaceWidgets(both, withFormer, '/chat').filter(w => parts.includes(w.id));
  assert.ok(a.every(w => w.rail === 'chat.right.widget' && !w.removed));
  // The publication card had been taken off: the Git panel's place is used.
  const panelOnly = [both[0]!, { ...both[1]!, removed: true }];
  const b = mergeWorkspaceWidgets(panelOnly, withFormer, '/chat').filter(w => parts.includes(w.id));
  assert.ok(b.every(w => w.rail === 'chat.left.widget' && !w.removed));
});

test('the Git card of a stored chat becomes the Git stack, at its place and height, with the pull requests and jobs', () => {
  const former = ['plugin:@timon/git:repository', 'plugin:@timon/git:git-remote', 'plugin:@timon/git:Git'];
  const parts = ['plugin:git:branches', 'plugin:git:graph', 'plugin:git:publish'];
  const kanban = ['plugin:kanban:pull-requests', 'plugin:kanban:landings', 'plugin:github-issues:issues'];
  const docker = 'plugin:docker-supervision:docker';
  const withFormer = constraints.map(c => parts.includes(c.id) ? { ...c, formerIds: former } : c);
  // A chat row stored before the split: the Git card under Docker, the
  // pull request widgets never named (they shipped with the stack).
  const stored = [
    { id: 'plugin:@timon/missions:Missions', rail: 'chat.left.widget', rang: 0, hauteur: 300 },
    { id: docker, rail: 'chat.right.widget', rang: 0, hauteur: 200 },
    { id: 'plugin:@timon/git:repository', rail: 'chat.right.widget', rang: 1, hauteur: 410, heightMode: 'fill', fillPercent: 70 },
  ];
  const merged = mergeWorkspaceWidgets(stored, withFormer, '/chat');
  const right = merged.filter(w => !w.removed && w.rail === 'chat.right.widget').sort((x, y) => x.rang - y.rang);
  assert.deepEqual(right.map(w => w.id), [docker, ...parts, ...kanban], 'below Docker, where the card stood');
  const stack = right.filter(w => w.id !== docker);
  assert.equal(new Set(stack.map(w => w.group)).size, 1);
  assert.ok(stack[0]!.group);
  assert.deepEqual(stack.map(w => w.activeTab === true), [true, false, false, false, false, false], 'Branches in front');
  assert.ok(stack.every(w => w.hauteur === 410 && w.heightMode === 'fill' && w.fillPercent === 70), 'at the card\'s height');
  assert.equal(right[0]!.group, undefined, 'Docker stays a card of its own');

  // Pull requests already placed or put away by the person: left as they are.
  const placed = [...stored, { id: kanban[0]!, rail: 'gauche', rang: 0, hauteur: 300 }, { id: kanban[1]!, rail: 'droite', rang: 0, hauteur: 300, removed: true }];
  const kept = mergeWorkspaceWidgets(placed, withFormer, '/chat');
  assert.equal(kept.find(w => w.id === kanban[0])?.rail, 'gauche');
  assert.equal(kept.find(w => w.id === kanban[1])?.removed, true);

  // The Git card had been taken out: nothing comes back, and the pull
  // requests have no stack to join.
  const away = mergeWorkspaceWidgets([stored[0]!, stored[1]!, { ...stored[2]!, removed: true }], withFormer, '/chat');
  assert.ok([...parts, ...kanban].every(id => away.find(w => w.id === id)?.removed === true));
});

test('a widget added to the Git stack later joins it where the person moved it', () => {
  const docker = 'plugin:docker-supervision:docker';
  const stack = 'stack:mine:4';
  // The Git widgets moved into the left column, stacked there with Docker;
  // the jobs widget unknown to the row.
  const stored = formerChat()
    .filter(w => w.id !== 'plugin:kanban:landings')
    .map(w => (w.id.startsWith('plugin:git:') || w.id === 'plugin:kanban:pull-requests' || w.id === 'plugin:github-issues:issues' || w.id === docker
      ? { ...w, rail: 'chat.left.widget', group: stack, activeTab: w.id === docker ? true : undefined, rang: 10 + w.rang }
      : w));
  const merged = mergeWorkspaceWidgets(stored, constraints, '/chat');
  const jobs = merged.find(w => w.id === 'plugin:kanban:landings')!;
  assert.equal(jobs.rail, 'chat.left.widget');
  assert.equal(jobs.group, stack);
  assert.ok(!jobs.activeTab && !jobs.removed);
  const tabs = merged.filter(w => !w.removed && w.group === stack).sort((a, b) => a.rang - b.rang).map(w => w.id);
  assert.equal(tabs.at(-1), 'plugin:kanban:landings', 'at the end of the stack');

  // A sibling taken out of every stack makes no new stack around it.
  const loose = stored.map(w => (w.group === stack ? { ...w, group: undefined, activeTab: undefined } : w));
  assert.equal(mergeWorkspaceWidgets(loose, constraints, '/chat').find(w => w.id === 'plugin:kanban:landings')?.removed, true);
});

test('Issues joins a Git stack stored before it, as its last tab, behind the one in front', () => {
  const issues = 'plugin:github-issues:issues';
  // A view saved with the five-tab stack, the person having brought Pull requests to the front.
  const stored = formerChat()
    .filter(w => w.id !== issues)
    .map(w => (w.group ? { ...w, activeTab: w.id === 'plugin:kanban:pull-requests' ? true : undefined } : w));
  const merged = mergeWorkspaceWidgets(stored, constraints, '/chat');
  const tabs = merged.filter(w => !w.removed && w.group === 'stack:git').sort((a, b) => a.rang - b.rang);
  assert.deepEqual(tabs.map(w => w.id.split(':').at(-1)), ['branches', 'graph', 'publish', 'pull-requests', 'landings', 'issues']);
  assert.deepEqual(tabs.filter(w => w.activeTab).map(w => w.id), ['plugin:kanban:pull-requests'], 'the tab in front stays in front');
  // Without the plugin, the widget never registers: the stack keeps its five tabs.
  const without = mergeWorkspaceWidgets(stored, constraints.filter(c => c.id !== issues), '/chat');
  assert.equal(without.filter(w => !w.removed && w.group === 'stack:git').length, 5);
});

// TODO #479: the agent strip became the Working agents widget. It was on
// screen on every view, so a view stored before it gets it in the middle of
// the top bar, whatever it did with the former "Agents list" card. The
// marker is the id's absence from the row: it did not exist before #479, and a
// row that names it was written since — a removal there is the user's.
test('Working agents lands in the middle of the top bar on every view that never named it', () => {
  const working = 'plugin:@timon/agents:working';
  const team = 'plugin:@timon/agents:team';
  const withWorking: WidgetConstraints[] = [
    ...constraints.filter(c => c.id !== team),
    { id: working, defaultHeight: 300, minHeight: 120, defaultZone: 'topbar.center.widget', defaultRank: 99, placedByDefault: true },
  ];
  const placeOf = (raw: unknown, view = '/') => mergeWorkspaceWidgets(raw, withWorking, view).find(w => w.id === working);
  for (const view of ['/', '/chat', '/agents']) {
    assert.equal(placeOf(null, view)?.rail, 'topbar.center.widget', `fresh install, ${view}`);
    assert.ok(!placeOf(null, view)?.removed);
  }
  // Views customised before #479: the list card removed, placed in the
  // cockpit, or placed in a chat column tab (the regression, 28/10/2026).
  for (const stored of [
    [{ id: MAIN_AGENT_WIDGET_ID, rail: 'centre', rang: 0, hauteur: 520 }, { id: team, rail: 'gauche', rang: 3, hauteur: 300, removed: true }],
    [{ id: MAIN_AGENT_WIDGET_ID, rail: 'centre', rang: 0, hauteur: 520 }, { id: team, rail: 'gauche', rang: 1, hauteur: 280 }],
    [{ id: team, rail: 'chat.right.widget#muvis5up', rang: 1, hauteur: 300 }],
  ]) {
    for (const view of ['/', '/chat']) {
      assert.equal(placeOf(stored, view)?.rail, 'topbar.center.widget', `${view} ${JSON.stringify(stored)}`);
      assert.ok(!placeOf(stored, view)?.removed);
    }
  }
  // Removed from the top bar after #479: it stays away, on that view only.
  const away = [{ id: working, rail: 'topbar.center.widget', rang: 0, hauteur: 300, removed: true }];
  assert.equal(placeOf(away)?.removed, true);
  assert.equal(placeOf([], '/chat')?.removed, undefined);
  // Moved by hand: it stays where it was put.
  assert.equal(placeOf([{ id: working, rail: 'sidebar.left.widget', rang: 0, hauteur: 300 }])?.rail, 'sidebar.left.widget');
});

test('a card split into several widgets hands its place to all of them, as one stack', () => {
  const card = 'plugin:@acme/tools:card';
  const parts = ['plugin:@acme/tools:a', 'plugin:@acme/tools:b', 'plugin:@acme/tools:c'];
  const split: WidgetConstraints[] = [
    ...constraints,
    ...parts.map((id, i) => ({ id, defaultHeight: 200, minHeight: 100, defaultZone: 'droite', defaultRank: 10 + i, formerIds: [card] })),
  ];
  const docker = 'plugin:docker-supervision:docker';
  const stored = [
    { id: card, rail: 'chat.right.widget', rang: 0, hauteur: 340, heightMode: 'fill', fillPercent: 60 },
    { id: docker, rail: 'chat.right.widget', rang: 1, hauteur: 260 },
  ];
  const merged = mergeWorkspaceWidgets(stored, split, '/chat');
  const heirs = parts.map((id) => merged.find((w) => w.id === id)!);
  assert.ok(heirs.every((w) => !w.removed && w.rail === 'chat.right.widget'), 'all three where the card stood');
  assert.equal(new Set(heirs.map((w) => w.group)).size, 1, 'one stack');
  assert.ok(heirs[0]!.group, 'a real stack, not three loose cards');
  assert.deepEqual(heirs.map((w) => w.activeTab === true), [true, false, false], 'the first part in front');
  assert.ok(heirs.every((w) => w.hauteur === 340 && w.heightMode === 'fill' && w.fillPercent === 60), 'at the card\'s height');
  const column = merged.filter((w) => !w.removed && w.rail === 'chat.right.widget').sort((a, b) => a.rang - b.rang).map((w) => w.id);
  assert.deepEqual(column, [...parts, docker], 'above the card that followed it');

  // The card was a background tab of the person's own stack: the parts stay
  // there, behind the tab that was in front.
  const stack = 'stack:mine:1';
  const tabbed = [
    { ...stored[0]!, group: stack },
    { ...stored[1]!, group: stack, activeTab: true },
  ];
  const kept = mergeWorkspaceWidgets(tabbed, split, '/chat');
  assert.ok(parts.every((id) => kept.find((w) => w.id === id)?.group === stack));
  assert.ok(parts.every((id) => !kept.find((w) => w.id === id)?.activeTab), 'Docker stays in front');
  assert.equal(kept.find((w) => w.id === docker)?.activeTab, true);

  // The card had been taken out: so are its parts, nothing comes back.
  const away = mergeWorkspaceWidgets([{ ...stored[0]!, removed: true }, stored[1]!], split, '/chat');
  assert.ok(parts.every((id) => away.find((w) => w.id === id)?.removed === true));
});

test('an emptied column comes back with the widgets it starts with, except the ones placed elsewhere', () => {
  const zone = 'chat.right.widget';
  const start = mergeWorkspaceWidgets(null, constraints, '/chat');
  const inColumn = (layout: typeof start) => layout.filter(w => !w.removed && w.rail === zone).sort((a, b) => a.rang - b.rang).map(w => w.id);
  const [first, second] = inColumn(start);
  const empty = removeWidget(removeWidget(start, first!), second!);
  assert.deepEqual(inColumn(empty), []);
  assert.deepEqual(inColumn(rebuildColumn(empty, '/chat', zone, true)), [first, second]);

  const elsewhere = removeWidget(moveWidget(start, first!, 'chat.left.widget', null), second!);
  const back = rebuildColumn(elsewhere, '/chat', zone, true);
  assert.deepEqual(inColumn(back), [second]);
  assert.equal(back.find(w => w.id === first)!.rail, 'chat.left.widget');

  // Nothing of its own left to bring back: "Your widget here" holds it.
  const moved = moveWidget(moveWidget(start, first!, 'chat.left.widget', null), second!, 'chat.left.widget', null);
  const held = inColumn(rebuildColumn(moved, '/chat', zone, true));
  assert.equal(held.length, 1);
  assert.ok(isAddWidgetPlaceholder(held[0]!));
});
