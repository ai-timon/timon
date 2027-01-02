/**
 * Settings: saving one row must not wipe what was typed, and not yet saved, in
 * another row; the save bar keeps or drops what was typed, and closing over it
 * asks. Real `SettingsDialog`, jsdom, a fetch the test answers.
 *
 * Elements are tested for being there, never compared to `null`: a failed
 * comparison would print the whole document.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { mountSettings } from './settings-test-dom';

const mount = (t: TestContext) => mountSettings(t, { param: 'system/diagnostics' });

test('saving one row keeps what was typed and not yet saved in another row', async (t) => {
  const w = await mount(t);
  assert.ok(w.field(), 'the text row is on screen');
  assert.ok(w.toggle(), 'the switch row is on screen');
  await w.type(w.field(), 'Cannelle');
  assert.equal(w.field()!.value, 'Cannelle', 'the draft shows in the field');
  await w.click(w.toggle());
  assert.deepEqual(w.puts, [{ key: 'TIMON_BETA_SWITCH', value: 'true' }], 'only the switch was saved');
  assert.equal(w.field()!.value, 'Cannelle', `the unsaved draft of the other row was wiped: it shows ${JSON.stringify(w.field()!.value)}`);
});

test('the save bar keeps what was typed, shows the saved value and goes away', async (t) => {
  const w = await mount(t);
  assert.ok(!w.button('Save'), 'nothing to save yet');
  await w.type(w.field(), 'Indigo');
  await w.click(w.button('Save'));
  assert.deepEqual(w.puts, [{ key: 'TIMON_ALPHA_LABEL', value: 'Indigo' }]);
  assert.equal(w.field()!.value, 'Indigo');
  assert.ok(!w.button('Save'), 'the saved row is no longer dirty');
});

test('Cancel in the save bar gives the saved value back, and typing it again leaves nothing to save', async (t) => {
  const w = await mount(t);
  await w.type(w.field(), 'Indigo');
  await w.click(w.button('Cancel'));
  assert.equal(w.field()!.value, 'Sable');
  assert.ok(!w.button('Save'));
  await w.type(w.field(), 'Indigo');
  await w.type(w.field(), 'Sable');
  assert.ok(!w.button('Save'));
  assert.deepEqual(w.puts, []);
});

test('closing over an unsaved value asks inside the window, and keeps it unless told to discard', async (t) => {
  const w = await mount(t);
  await w.type(w.field(), 'Indigo');
  await w.click(w.button('Close'));
  assert.ok(w.button('Discard'), 'asked in the window');
  assert.equal(w.doc.querySelectorAll('[role="dialog"]').length, 1, 'and not in a second one over it');
  assert.equal(w.at(), 'system/diagnostics', 'still open');
  await w.click(w.button('Cancel'));
  assert.equal(w.field()!.value, 'Indigo', 'still there to be saved');
  await w.click(w.button('Close'));
  await w.click(w.button('Discard'));
  assert.equal(w.at(), null);
  assert.equal(w.doc.querySelectorAll('[role="dialog"]').length, 0);
});

test('on a phone, the categories keep the save bar and the question asked on closing', async (t) => {
  const w = await mountSettings(t, { param: 'system/diagnostics', width: 360 });
  await w.type(w.field(), 'Indigo');
  await w.click(w.button('Back'));
  assert.ok(!w.field(), 'the categories replaced the page');
  assert.ok(w.button('Save'), 'what was typed still waits there');
  await w.click(w.button('Close'));
  assert.ok(w.button('Discard'), 'asked over the categories');
  await w.click(w.button('Cancel'));
  assert.equal(w.at(), 'system/diagnostics', 'still open');
  await w.click(w.link('System'));
  assert.equal(w.field()!.value, 'Indigo', 'still there to be saved');
  await w.click(w.button('Back'));
  await w.click(w.button('Close'));
  await w.click(w.button('Discard'));
  assert.equal(w.at(), null);
  assert.deepEqual(w.puts, []);
});

test('Escape leaves what is on top first: the question, the search, then the window', async (t) => {
  const w = await mount(t);
  await w.type(w.field(), 'Indigo');
  await w.click(w.button('Close'));
  await w.escape(w.button('Discard')!);
  assert.ok(!w.button('Discard'), 'the question is answered no');
  await w.click(w.button('Cancel'));
  await w.type(w.search(), 'beta');
  await w.escape(w.search()!);
  assert.equal(w.search()!.value, '');
  assert.equal(w.at(), 'system/diagnostics');
  await w.escape(w.field()!);
  assert.equal(w.at(), null, 'nothing left inside: the window closes');
});
