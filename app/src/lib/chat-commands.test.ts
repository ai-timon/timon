/** What the page does with the commands plugins answer: list them in the `/` menu, read the daemon's answer. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SkillItem } from '@/components/chat/chat-types';
import { commandReceipt, commandRows, isCommandFailure } from './chat-commands';
import { setLocale, t } from './i18n';
import './i18n-test-locales';

const GOAL = { name: 'goal', id: 'goals:goal', plugin: 'goals', description: 'Sets a goal.', argumentHint: '<text>' };

test('a command is listed by its short name, or by its full one when a skill holds the short one', () => {
  assert.deepEqual(commandRows([GOAL], []), [
    { id: 'goal', description: 'Sets a goal.', source: 'plugin', format: 'plugin-cmd', argument_hint: '<text>' },
  ]);
  const skill: SkillItem = { id: 'Goal', source: 'timon' };
  assert.equal(commandRows([GOAL], [skill])[0]?.id, 'goals:goal');
  assert.equal(commandRows([GOAL], [{ ...skill, shadowed: true }])[0]?.id, 'goal', 'a hidden copy takes nothing');
  assert.equal('argument_hint' in commandRows([{ ...GOAL, argumentHint: null }], [])[0]!, false);
});

test('a command shipped with Timon reads in the language of the page, another as its author wrote it', () => {
  const shipped = { ...GOAL, id: 'goal:goal', plugin: 'goal', description: 'Written by the daemon.', argumentHint: '<goal>' };
  setLocale('fr');
  try {
    const [row, other] = commandRows([shipped, GOAL], []);
    assert.equal(row?.description, t('pluginsPage.packages.goal.commands.goal.description'));
    assert.match(row?.description ?? '', /^Fait travailler/); // french-ok: what a French page shows
    assert.match(row?.argument_hint ?? '', /^<but>/); // french-ok: what a French page shows
    assert.equal(other?.description, 'Sets a goal.');
  } finally {
    setLocale('en');
  }
});

test('only an answer that carries a command is one', () => {
  assert.deepEqual(commandReceipt({ ok: true, command: { name: 'goal', plugin: 'goals', message: 'Set.' } }), { name: 'goal', message: 'Set.' });
  assert.deepEqual(commandReceipt({ ok: true, command: { name: 'goal', plugin: 'goals', message: null } }), { name: 'goal', message: null });
  for (const other of [null, undefined, {}, { ok: true }, { command: null }, { command: 'goal' }, { mission_id: 'm' }]) assert.equal(commandReceipt(other), null);
  assert.equal(isCommandFailure({ code: 'chat_command_failed' }), true);
  assert.equal(isCommandFailure({ code: 'backend_exhausted' }), false);
});
