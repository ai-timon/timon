/** `mission.row`: a plugin draws the line of every list, and the product's comes back when it leaves. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { conversation, daemon, openRail, wait, work } from './mission-rail.fixture';

test('a plugin draws every line from useMissionRow(); the list keeps its menu and the works', async () => {
  const ui = await openRail(daemon({
    pages: { '': { conversations: [conversation('m-1', 'Launch', { works: { total: 1, waiting: 1 }, waiting: [wait('w-1')] }), conversation('m-2', 'Gift ideas', { project: 'blog' })] } },
    works: { 'm-1': [work('w-1', 'Pictures', 'waiting', { waiting: [wait('w-1')] })] },
  }));
  const slots = await import('@/lib/plugin-host/slots');
  const { UI_KIT } = await import('@/lib/plugin-host/ui-kit');
  const { useMissionRow } = await import('./mission-row-context');
  assert.equal(UI_KIT.useMissionRow, useMissionRow);
  assert.equal(slots.slotKind('mission.row'), 'single');
  let leave = () => {};
  try {
    await ui.until(() => ui.order().length === 2, 'the product lines');
    function Plain() {
      const row = useMissionRow();
      return row && ui.React.createElement('button', { 'data-plain': `${row.id} ${row.state} ${row.project ?? '-'} ${row.works.total}`, onClick: row.open }, row.title, row.stateLabel);
    }
    await ui.React.act(async () => { leave = slots.register({ slot: 'mission.row', pluginId: 'acme' }, Plain); });
    await ui.until(() => ui.all('[data-plain]').length === 2, 'the plugin lines');
    assert.deepEqual(ui.all('[data-plain]').map((node) => node.dataset.plain), ['m-1 waiting - 1', 'm-2 idle blog 0']);
    assert.match(ui.all('[data-plain]')[0]!.textContent ?? '', /Permission requested/);
    await ui.click(ui.all('[data-plain]')[0]);
    assert.deepEqual(ui.picked, [{ id: 'w-1', card: 'card-w-1' }]);
    await ui.menu('m-2');
    assert.ok(ui.item('Rename'));
    await ui.click(ui.host.querySelector('[data-mission-works-toggle]'));
    await ui.until(() => !!ui.host.querySelector('[data-mission-work="w-1"]'), 'the works under the plugin line');
    await ui.React.act(async () => { leave(); });
    await ui.until(() => ui.all('[data-plain]').length === 0 && ui.all('[data-title]', ui.row('m-2')!).length === 1, 'the product lines again');
  } finally { leave(); await ui.close(); }
});

test('the missions module registers the product line as the fallback', () => {
  const source = readFileSync(new URL('../../plugins-client/missions.tsx', import.meta.url), 'utf8');
  assert.match(source, /slot: MISSION_ROW_SLOT, fallback: true \}, ProductMissionRow/);
});
