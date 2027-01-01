/**
 * Where Settings shows: an island of the page's workspace when there is one
 * with room for it, a dialog everywhere else. The workspace is a stand-in that
 * records what it is asked.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { IslandContent, IslandTab } from '@/lib/island-tree';
import { waitUntil } from '@/lib/test-wait';
import { mountSettings } from './settings-test-dom';

async function mountHost(t: TestContext, { param, workspace, refuses = false }: {
  param: string | null;
  workspace: 'wide' | 'narrow' | 'none';
  refuses?: boolean;
}) {
  const bus = await import('@/lib/island-bus');
  const slots = await import('@/lib/plugin-host/slots');
  const { parseSettingsIslandParams } = await import('@/lib/settings-island');
  const { forgetSettingsAddress } = await import('@/lib/settings-navigation');
  const opened: { content: IslandContent; edge: string }[] = [];
  const activated: string[] = [];
  const closed: string[] = [];
  let tabs: IslandTab[] = [];
  const show = (next: IslandTab[]) => { tabs = next; bus.publishIslandTabs(handle, tabs, workspace === 'narrow'); };
  const handle = {
    open: () => false,
    openTab: (content: IslandContent, edge: string) => {
      opened.push({ content, edge });
      if (refuses) return null;
      show([{ id: 't1', content } as IslandTab]);
      return 't1';
    },
    activate: (id: string) => { activated.push(id); },
    // As the type's own `onClose` does (`plugins-client/settings.tsx`).
    close: (id: string) => { closed.push(id); show([]); forgetSettingsAddress(); },
  };
  slots.resetSlotsForTests();
  slots.declareSlot('island.content', 'list');
  // As `mountBundledClients` does it: no `official` flag on a module of the product.
  slots.register({
    slot: 'island.content', pluginId: '@timon/settings', key: 'settings',
    island: { title: 'Settings', parseParams: parseSettingsIslandParams },
  } as Parameters<typeof slots.register>[0], () => null);
  // Loaded once there is a window: `next/dynamic` decides at import whether it runs on a server.
  const w = await mountSettings(t, { param, element: async (React) => React.createElement((await import('./settings-dialog-host')).SettingsDialogHost) });
  let withdraw = () => {};
  if (workspace !== 'none') await w.act(() => { withdraw = bus.announceIslandWorkspace(handle); show([]); });
  t.after(() => { withdraw(); slots.resetSlotsForTests(); });
  await w.flush();
  const dialogs = () => w.doc.querySelectorAll('[role="dialog"]').length;
  // The dialog's code is fetched the first time it is needed.
  const dialogShown = () => waitUntil((fn) => w.act(fn), () => dialogs() > 0, 'the Settings dialog');
  const narrowDown = () => w.act(() => { bus.publishIslandTabs(handle, tabs, true); });
  return { ...w, opened, activated, closed, dialogs, dialogShown, narrowDown };
}

test('an island open when the window narrows stays the only Settings', async (t) => {
  const w = await mountHost(t, { param: 'models', workspace: 'wide' });
  await w.narrowDown();
  await w.act(() => { w.router.push('/?settings=system'); });
  // Longer than the wait for a workspace, past which a dialog would come.
  await w.act(() => new Promise<void>((resolve) => { setTimeout(resolve, 1700); }));
  assert.equal(w.dialogs(), 0);
  assert.equal(w.activated.at(-1), 't1');
});

test('a page with a workspace opens Settings as a popup of it, where the address says', async (t) => {
  const w = await mountHost(t, { param: 'models/backends', workspace: 'wide' });
  assert.deepEqual(w.opened, [{ content: { type: '@timon/settings:settings', params: { at: 'models/backends' } }, edge: 'float' }]);
  assert.equal(w.dialogs(), 0);
});

test('a link brings the open island forward; the reader scrolling through it does not', async (t) => {
  const w = await mountHost(t, { param: 'models', workspace: 'wide' });
  const { followSettingsScroll } = await import('@/lib/settings-navigation');
  const before = w.activated.length;
  await w.act(() => { followSettingsScroll({ category: 'models', tab: 'fallback' }); });
  await w.flush();
  assert.equal(w.at(), 'models/fallback', 'the address follows');
  assert.equal(w.activated.length, before);
  await w.act(() => { w.router.push('/?settings=system'); });
  await w.flush();
  assert.equal(w.activated.length, before + 1);
  assert.equal(w.opened.length, 1, 'never a second one');
});

test('closing the island cleans the address and leaves it closed', async (t) => {
  const w = await mountHost(t, { param: 'models', workspace: 'wide' });
  const { closeIslandTab } = await import('@/lib/island-bus');
  await w.act(() => { closeIslandTab('t1'); });
  await w.flush();
  assert.equal(w.at(), null);
  assert.equal(w.opened.length, 1);
});

test('Back closes the island, unless something typed waits in it', async (t) => {
  const w = await mountHost(t, { param: 'models', workspace: 'wide' });
  const { setSettingsDraft } = await import('@/lib/settings-drafts');
  // A real Back changes the address, then tells: the page has not rendered in between.
  const back = async () => {
    await w.act(() => {
      w.router.replace('/');
      w.dom.window.dispatchEvent(new w.dom.window.PopStateEvent('popstate'));
    });
    await w.flush();
  };
  setSettingsDraft('TIMON_ALPHA_LABEL', 'Indigo');
  await back();
  assert.deepEqual(w.closed, []);
  setSettingsDraft('TIMON_ALPHA_LABEL', null);
  await w.act(() => { w.router.push('/?settings=models'); });
  await w.flush();
  await back();
  assert.deepEqual(w.closed, ['t1']);
});

test('a narrow workspace, or one that refuses, gives the dialog', async (t) => {
  await t.test('narrow', async (s) => {
    const w = await mountHost(s, { param: 'models', workspace: 'narrow' });
    await w.dialogShown();
    assert.equal(w.opened.length, 0);
    assert.equal(w.dialogs(), 1);
  });
  await t.test('refused', async (s) => {
    const w = await mountHost(s, { param: 'models', workspace: 'wide', refuses: true });
    await w.dialogShown();
    assert.equal(w.opened.length, 1, 'asked once');
    assert.equal(w.dialogs(), 1);
  });
});

test('a page without a workspace gives the dialog, once it had the time to announce one', async (t) => {
  const w = await mountHost(t, { param: 'models', workspace: 'none' });
  assert.equal(w.dialogs(), 0);
  await w.dialogShown();
  assert.equal(w.dialogs(), 1);
});
