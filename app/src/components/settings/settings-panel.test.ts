/** Moving around in Settings: the categories at each width, the search, and the way back. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { DIAGNOSTICS, mountSettings, type FakeRow } from './settings-test-dom';

const ROWS: readonly FakeRow[] = [
  ...DIAGNOSTICS,
  { key: 'TIMON_RESOURCE_GUARD_ENABLED', type: 'bool', value: true, group: 'Resources' },
];

const nav = (doc: Document) => doc.querySelector('nav[aria-label="Categories"]');

test('a category is a page, and what says where it sits follows', async (t) => {
  const w = await mountSettings(t, { param: 'system/diagnostics', rows: ROWS, width: 1000 });
  assert.equal(w.title(), 'System');
  assert.equal(w.link('System')?.getAttribute('aria-current'), 'page');
  await w.click(w.link('Missions'));
  assert.equal(w.title(), 'Missions');
  assert.equal(w.at(), 'missions');
  assert.equal(w.link('Missions')?.getAttribute('aria-current'), 'page');
  assert.ok(!w.link('System')?.hasAttribute('aria-current'));
  assert.ok(w.doc.querySelector('[data-setting="TIMON_RESOURCE_GUARD_ENABLED"]'));
});

test('a search leads to the row it found, lit, in its own page', async (t) => {
  const w = await mountSettings(t, { param: 'resources', rows: ROWS, width: 1000 });
  await w.type(w.search(), 'beta');
  assert.equal(w.title(), 'Results');
  assert.ok(!w.toggle(), 'results are links, not a second copy of the rows');
  await w.click(w.doc.querySelector<HTMLElement>('[data-hit="TIMON_BETA_SWITCH"] button'));
  assert.equal(w.at(), 'system/diagnostics');
  assert.ok(w.toggle(), 'on the page that holds it');
  assert.match(w.doc.querySelector('[data-setting="TIMON_BETA_SWITCH"]')!.className, /bg-kit-primary/, 'and lit');
  assert.equal(w.search()!.value, '');
});

test('in a narrow island the categories fold to icons, and the search opens over the page', async (t) => {
  const w = await mountSettings(t, { param: 'resources', rows: ROWS, width: 700 });
  assert.ok(nav(w.doc), 'still beside the page');
  assert.equal(w.link('Missions')?.textContent, '', 'an icon, named for who cannot see it');
  assert.ok(!w.search());
  await w.click(w.button('Search settings'));
  assert.ok(w.search());
  await w.escape(w.search()!);
  assert.equal(w.title(), 'Missions', 'the page it was opened over');
});

test('at the width of a phone the categories are a page, and a link opens the one it names', async (t) => {
  const w = await mountSettings(t, { param: 'resources', rows: ROWS, width: 360 });
  assert.equal(w.title(), 'Missions');
  assert.ok(!nav(w.doc));
  await w.click(w.button('Back'));
  assert.ok(nav(w.doc));
  assert.equal(w.title(), null);
  await w.click(w.link('System'));
  assert.equal(w.title(), 'System');
  assert.ok(!nav(w.doc));
});

test('opened with no page in mind, a phone starts on the categories', async (t) => {
  const w = await mountSettings(t, { param: 'interface', rows: ROWS, width: 360 });
  assert.ok(nav(w.doc));
  assert.ok(!w.doc.querySelector('[data-settings-panel] header h2'));
});

test('the account opens from the top of the categories, the licence from their foot, for the superadmin', async (t) => {
  const w = await mountSettings(t, { param: 'resources', rows: ROWS, width: 1000, user: true });
  const account = Array.from(w.doc.querySelectorAll<HTMLElement>('nav button')).find((b) => b.textContent?.includes('Ada Lovelace'));
  await w.click(account ?? null);
  assert.equal(w.at(), 'profile');
  assert.equal(w.title(), 'Account');
  assert.ok(w.button('Sign out'));
  await w.click(w.link('License'));
  assert.equal(w.at(), 'license');
  assert.equal(w.title(), 'License');
});

test('a licence link from someone else falls back to the categories', async (t) => {
  const w = await mountSettings(t, { param: 'license', rows: ROWS, width: 1000 });
  assert.notEqual(w.title(), 'License');
  assert.ok(!w.link('License'));
});

test('a superadmin has no licence entry where the machine does not show that page', async (t) => {
  const w = await mountSettings(t, { param: 'license', rows: ROWS, width: 1000, user: true, pages: ['/settings'] });
  assert.ok(nav(w.doc), 'Settings itself is allowed');
  assert.ok(!w.link('License'));
  assert.notEqual(w.title(), 'License', 'nor from a pasted link');
});

test('a floating card steps aside for the dialog, not for the island it can be opened beside', async (t) => {
  const probe = async (React: typeof import('react')) => {
    const { UI_KIT } = await import('@/lib/plugin-host/ui-kit');
    return React.createElement(function Card() { return React.createElement('output', null, String(UI_KIT.useSettingsOpen())); });
  };
  const shown = (doc: Document) => doc.querySelector('output')?.textContent;
  await t.test('island', async (s) => {
    const w = await mountSettings(s, {
      param: 'resources', rows: ROWS, width: 1000,
      element: async (React) => {
        const { SettingsIsland } = await import('./settings-dialog');
        const { IslandContentContext } = await import('@/components/islands/island-content');
        const value = {
          islandId: 'i1', tabId: 't1', type: '@timon/settings:settings', params: {}, setParams() {}, setTitle() {}, close() {},
          focused: true, active: true, primary: true,
        };
        return React.createElement(IslandContentContext.Provider, { value }, React.createElement(SettingsIsland), await probe(React));
      },
    });
    assert.equal(w.title(), 'Missions', 'Settings is on screen');
    assert.equal(shown(w.doc), 'false');
  });
  await t.test('dialog', async (s) => {
    const w = await mountSettings(s, {
      param: 'resources', rows: ROWS, width: 1000,
      element: async (React) => React.createElement('div', null, React.createElement((await import('./settings-dialog')).SettingsDialog), await probe(React)),
    });
    assert.equal(w.title(), 'Missions');
    assert.equal(shown(w.doc), 'true');
  });
});

test('a pane that shows a page of its own hands its name and its way back to the window', async (t) => {
  const { SettingsSubpageScope, useSettingsSubpage } = await import('./settings-subpage');
  const published: unknown[] = [];
  let back = 0;
  const w = await mountSettings(t, {
    param: null,
    element: (React) => {
      function Pane() {
        const inside = useSettingsSubpage({ title: 'Acme', parent: 'Providers', onBack: () => { back += 1; } });
        return React.createElement('p', null, inside ? 'bare' : 'breadcrumb');
      }
      const onChange = (tab: string, page: { title: string | null; onBack: () => void } | null) => {
        published.push(page && { tab, title: page.title });
        page?.onBack();
      };
      return React.createElement('div', null,
        React.createElement(SettingsSubpageScope, { tab: 'backends', onChange, children: React.createElement(Pane) }),
        React.createElement(Pane));
    },
  });
  assert.equal(w.doc.getElementById('root')!.textContent, 'barebreadcrumb', 'outside the window it keeps its own');
  assert.deepEqual(published, [{ tab: 'backends', title: 'Acme' }]);
  assert.equal(back, 1);
});

test('a number refused over a valid draft holds the save bar, and cancelling takes the error away with it', async (t) => {
  const w = await mountSettings(t, { param: 'missions/capacity', width: 1000, rows: [{ key: 'TIMON_MISSION_MEM_MAX_GB', type: 'int', value: 4, group: 'Resources' }] });
  const field = () => w.doc.querySelector<HTMLInputElement>('[data-setting="TIMON_MISSION_MEM_MAX_GB"] input')!;
  const leave = async (value: string) => {
    await w.act(() => { field().focus(); });
    await w.type(field(), value);
    await w.act(() => { field().blur(); });
    await w.flush();
  };
  await leave('6');
  assert.equal(w.button('Save')?.disabled, false, 'a valid draft can be saved');
  await leave('6.5');
  assert.equal(field().getAttribute('aria-invalid'), 'true');
  assert.equal(w.button('Save')?.disabled, true, 'the 6 kept behind what the field shows cannot');
  await w.click(w.button('Cancel'));
  assert.equal(field().value, '4');
  assert.equal(field().getAttribute('aria-invalid'), null);
  assert.doesNotMatch(w.doc.querySelector('[data-setting="TIMON_MISSION_MEM_MAX_GB"]')!.textContent!, /whole number/i);
  await leave('7');
  assert.equal(w.button('Save')?.disabled, false, 'and the bar is free again');
});
