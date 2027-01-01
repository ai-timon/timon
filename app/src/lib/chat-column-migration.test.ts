import assert from 'node:assert/strict';
import test from 'node:test';
import { columnZoneOf, LEGACY_CHAT_COLUMN_IDS } from '@/components/widget-host/column-widget';
import { columnsOf } from '@/components/widget-host/widget-columns';
import type { WidgetLayout } from '@/components/widget-host/widget-layout';
import { chatColumnPlacements, legacyAgentsColumns, legacyChatColumns, migrateSideColumnIslands } from './chat-column-migration';
import { closeBesidePage, unfoldIsland } from './island-slot';
import { allLeaves, collectLeaves, HOST_ROUTE, layoutRects, PAGE_COLUMN_TYPE, readIslandTree, type IslandTree, WIDGET_CARD_TYPE } from './island-tree';

const LEFT = 'chat.left.widget';
const RIGHT = 'chat.right.widget';
const FILES = `${LEFT}#files`;
const EXTRA = `${RIGHT}#extra`;
const [LEFT_CARD, RIGHT_CARD, , EXTRA_CARD] = LEGACY_CHAT_COLUMN_IDS as [string, string, string, string];

const columns = legacyChatColumns({
  ordre: [RIGHT, LEFT], masquees: [LEFT],
  largeurs: { [LEFT]: 350, [RIGHT]: 420, [EXTRA]: 280 },
  onglets: { [LEFT]: [FILES], [RIGHT]: [EXTRA] },
  actifs: { [LEFT]: FILES }, secondes: { [RIGHT]: EXTRA }, noms: { [FILES]: 'Project files' },
});

const route: IslandTree = {
  v: 1, focus: 'thread',
  root: { kind: 'leaf', id: 'thread', active: 'route', tabs: [{ id: 'route', content: { type: HOST_ROUTE, params: {} } }] },
};

const at = (id: string, rail: string, rang = 0, details: Partial<WidgetLayout> = {}): WidgetLayout => ({ id, rail, rang, hauteur: 300, ...details });
const widgetOf = (leaf: ReturnType<typeof collectLeaves>[number]) => leaf.tabs[0]?.content.params.widget;

test('a stored layout keeps widget placements, tab names, active tab, widths and collapse', () => {
  const stored = [
    at('branches', RIGHT, 3, { group: 'git', activeTab: true, heightMode: 'fill', fillPercent: 70 }),
    at('graph', RIGHT, 4, { group: 'git', heightMode: 'fill', fillPercent: 70 }),
    at('extra', EXTRA), at('missions', LEFT), at('files', FILES), at('removed', FILES, 5, { removed: true }),
    ...LEGACY_CHAT_COLUMN_IDS.map((id) => at(id, 'centre', 0, { removed: true })),
  ];
  const codec = chatColumnPlacements(columns);
  const current = codec.read(stored);
  assert.deepEqual(columnsOf(current, LEFT_CARD), { columns: [{ id: '1' }, { id: '2', name: 'Project files' }], front: '2' });
  assert.deepEqual(current.slice(0, 3), [
    { ...stored[0], rail: columnZoneOf(RIGHT_CARD, '1') },
    { ...stored[1], rail: columnZoneOf(RIGHT_CARD, '1') },
    { ...stored[2], rail: columnZoneOf(EXTRA_CARD, '1') },
  ]);
  assert.deepEqual(codec.write(current).slice(0, 6), stored.slice(0, 6), 'the previous version can read every original widget placement');

  const migrated = migrateSideColumnIslands(route, columns, new Set([LEFT_CARD, RIGHT_CARD, EXTRA_CARD]), 1720, 8);
  assert.equal(migrated.focus, route.focus);
  const folded = migrated.floats?.[0];
  assert.ok(folded?.minimized);
  assert.equal(widgetOf(folded.leaf), LEFT_CARD);
  const restored = unfoldIsland(readIslandTree(JSON.parse(JSON.stringify(migrated))), folded.leaf.id);
  assert.equal(restored.refused, null);
  const leaves = collectLeaves(restored.tree.root);
  assert.deepEqual(leaves.map((leaf) => widgetOf(leaf) ?? leaf.id), [RIGHT_CARD, EXTRA_CARD, 'thread', LEFT_CARD]);
  const rects = layoutRects(restored.tree, { x: 0, y: 0, width: 1720, height: 900 }, 8).islands;
  assert.deepEqual(leaves.map(({ id }) => Math.round(rects[id]!.width)), [420, 280, 646, 350]);
});

test('a previously moved column becomes a regular widget tab in its existing island', () => {
  const stored = readIslandTree({
    ...route,
    root: { kind: 'split', id: 'split', dir: 'row', ratios: [0.7, 0.3], children: [route.root, {
      kind: 'leaf', id: 'moved', active: 'legacy', tabs: [{ id: 'legacy', content: { type: PAGE_COLUMN_TYPE, params: { zone: RIGHT } } }],
    }] },
  });
  const migrated = migrateSideColumnIslands(stored, columns, new Set([RIGHT_CARD]), 1400, 8);
  assert.deepEqual(collectLeaves(migrated.root).map(({ id }) => id), ['thread', 'moved']);
  assert.deepEqual(allLeaves(migrated)[1]?.tabs, [{ id: 'legacy', content: { type: WIDGET_CARD_TYPE, params: { widget: RIGHT_CARD } } }]);
  assert.equal(migrated.root.kind === 'split' && migrated.root.ratios[1], 0.3);
  assert.equal(allLeaves(stored)[1]?.tabs[0]?.content.type, PAGE_COLUMN_TYPE, 'the source arrangement remains untouched');
});

test('closing the last Column stays closed on reload while the widgets remain available', () => {
  const occupied = new Set([RIGHT_CARD]);
  const migrated = migrateSideColumnIslands(route, columns, occupied, 1440, 8);
  const tab = allLeaves(migrated).find((leaf) => widgetOf(leaf) === RIGHT_CARD)?.tabs[0];
  assert.ok(tab);
  const { tree } = closeBesidePage(migrated, tab.id);
  const reloaded = readIslandTree(JSON.parse(JSON.stringify(tree)));
  assert.equal(migrateSideColumnIslands(reloaded, columns, occupied, 375, 8), reloaded);
  assert.deepEqual(collectLeaves(reloaded.root).map(({ id }) => id), ['thread']);
  assert.equal(chatColumnPlacements(columns).read([at('branches', RIGHT)])[0]?.rail, columnZoneOf(RIGHT_CARD, '1'));
});

test('Projects adopts the Agents side zones with the same widget order and width', () => {
  const columns = legacyAgentsColumns();
  const stored = [at('notifications', 'agents.left.widget'), at('tasks', 'agents.right.widget', 2)];
  const codec = chatColumnPlacements(columns);
  assert.deepEqual(codec.read(stored), [
    { ...stored[0], rail: columnZoneOf(LEFT_CARD, '1') },
    { ...stored[1], rail: columnZoneOf(RIGHT_CARD, '1') },
  ]);
  const migrated = migrateSideColumnIslands(route, columns, new Set([LEFT_CARD, RIGHT_CARD]), 1220, 8);
  const leaves = collectLeaves(migrated.root);
  assert.deepEqual(leaves.map((leaf) => widgetOf(leaf) ?? leaf.id), [LEFT_CARD, 'thread', RIGHT_CARD]);
  const rects = layoutRects(migrated, { x: 0, y: 0, width: 1220, height: 900 }, 8).islands;
  assert.deepEqual(leaves.map(({ id }) => Math.round(rects[id]!.width)), [280, 644, 280]);
});
