/**
 * A button of the conversation opens an island beside the chat and closes it again. Done
 * twice or twenty times, every column must get its width back.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addTab, allLeaves, closeTab, collectLeaves, defaultIslandTree, HOST_ROUTE, insertAt, insertAtRoot, insertAtShare, layoutRects, readIslandTree, removeLeaf, resizeAt,
  type IslandTree,
} from './island-tree';
import { GALLERY_PANEL, PINNED_PANEL, toggleConversationPanel } from './conversation-panels';
import { announceIslandWorkspace } from './island-bus';

const BOX = { x: 0, y: 0, width: 1380, height: 800 };
const STAGE = { box: BOX, gap: 8, minOf: () => ({ width: 280, height: 160 }) };
const PANEL = { type: PINNED_PANEL.type, params: { missionId: null } };

const leafOf = (tree: IslandTree, type: string) => allLeaves(tree).find((leaf) => leaf.tabs.some((tab) => tab.content.type === type))!;
const open = (tree: IslandTree, edge: 'left' | 'right' = 'right') => insertAtShare(tree, leafOf(tree, HOST_ROUTE).id, edge, PANEL, 0.32, STAGE).tree;
const close = (tree: IslandTree) => closeTab(tree, leafOf(tree, PANEL.type).tabs[0]!.id).tree;
const widths = (tree: IslandTree) => {
  const { islands } = layoutRects(tree, BOX, 8);
  return collectLeaves(tree.root).map((leaf) => Math.round(islands[leaf.id]!.width * 100) / 100);
};

/** A column on each side of the chat, as the chat page has once its columns are islands. */
function withColumns(): IslandTree {
  const left = insertAtRoot(defaultIslandTree(), 'left', { type: '@test:left', params: {} }).tree;
  const both = insertAtRoot(left, 'right', { type: '@test:right', params: {} }).tree;
  return resizeAt(resizeAt(both, both.root.id, 0, -0.1).tree, both.root.id, 1, 0.1).tree;
}

test('opening and closing the pinned messages leaves every column as wide as before', () => {
  for (const edge of ['right', 'left'] as const) {
    let tree = withColumns();
    const before = widths(tree);
    for (let i = 0; i < 20; i++) {
      tree = open(tree, edge);
      assert.equal(widths(tree).length, 4);
      tree = i % 2 ? close(tree) : removeLeaf(tree, leafOf(tree, PANEL.type).id).tree;
    }
    assert.deepEqual(widths(tree), before, edge);
  }
});

test('the two panels share one island, and its place comes back in every order of opening and closing', () => {
  let tree = withColumns();
  const before = widths(tree);
  const tabs = () => allLeaves(tree).flatMap((leaf) => leaf.tabs);
  const withdraw = announceIslandWorkspace({
    open: (content, edge, _pinned, share, beside) => {
      const host = allLeaves(tree).find((leaf) => leaf.tabs.some((tab) => tab.id === beside));
      tree = host ? addTab(tree, host.id, content).tree
        : insertAtShare(tree, leafOf(tree, HOST_ROUTE).id, edge as 'right', content, share!, STAGE).tree;
      return true;
    },
    activate: () => assert.fail('both are reached by opening'),
    close: (id) => { tree = closeTab(tree, id).tree; },
  });
  const press = (panel: typeof PINNED_PANEL) => toggleConversationPanel(panel, {
    present: true, narrow: false, tabs: tabs(), front: allLeaves(tree).map((leaf) => leaf.active),
  }, null);
  try {
    for (const [first, second] of [[PINNED_PANEL, GALLERY_PANEL], [GALLERY_PANEL, PINNED_PANEL]] as const) {
      for (const closing of [[0, 1], [1, 0]] as const) {
        press(first);
        press(second);
        const island = leafOf(tree, second.type);
        assert.deepEqual(island.tabs.map((tab) => tab.content.type), [first.type, second.type]);
        assert.equal(island.active, island.tabs[1]!.id, 'the one just asked for is in front');
        for (const i of closing) tree = closeTab(tree, island.tabs[i]!.id).tree;
        assert.deepEqual(widths(tree), before, `${first.key} first, tab ${closing[0]} closed first`);
      }
    }
    press(GALLERY_PANEL);
    press(GALLERY_PANEL);
    assert.deepEqual(widths(tree), before, 'the same button closes it');
  } finally { withdraw(); }
});

test('an arrangement stored with the panel open gives the place back too', () => {
  const before = widths(withColumns());
  const stored = JSON.parse(JSON.stringify(open(withColumns()))) as unknown;
  assert.deepEqual(widths(close(readIslandTree(stored))), before);
});

test('widths changed while the panel is open are kept: the chat alone takes its place back', () => {
  const tree = open(withColumns());
  const dragged = resizeAt(tree, tree.root.id, 0, 0.05).tree;
  const [left, chat, panel, right] = widths(dragged);
  assert.deepEqual(widths(close(dragged)), [left, chat! + 8 + panel!, right]);
});

test('with the chat gone from beside it, or opened without a share, the place goes to everyone as it always did', () => {
  const tree = open(withColumns());
  const apart = insertAt(tree, leafOf(tree, HOST_ROUTE).id, 'right', { type: '@test:between', params: {} }).tree;
  const shares = (t: IslandTree) => (t.root.kind === 'split' ? t.root.ratios : []);
  const left = shares(apart)[0]!;
  const panelShare = shares(apart)[3]!;
  assert.ok(Math.abs(shares(close(apart))[0]! - left / (1 - panelShare)) < 1e-9);

  const base = withColumns();
  const half = insertAt(base, leafOf(base, HOST_ROUTE).id, 'right', PANEL).tree;
  assert.ok(Math.abs(shares(close(half))[0]! - shares(half)[0]! / (1 - shares(half)[2]!)) < 1e-9);
});
