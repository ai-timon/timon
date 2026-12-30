/**
 * The computer-use level survives a round trip through the agent editor, and an agent saved
 * before the levels existed reads as "read" at most.
 *
 * Found in a live test: the setting was saved but read back as off, because the
 * agent's details and the agent list left the field out.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const { getAgent, upsertAgent, listAgents, patchAgentConfig } = await import('./agent.js');
const { agentConfig } = await import('./paths.js');
const { isReadingCommand, storedComputerUse } = await import('./computer-use/level.js');
type AgentConfig = import('./agent.js').AgentConfig;

const stored = (name: string): Record<string, unknown> => JSON.parse(readFileSync(agentConfig(name), 'utf8')) as Record<string, unknown>;
const listed = (name: string) => listAgents().find((agent) => agent.name === name);

/** An agent as a version older than the levels left it on disk. */
function formerAgent(name: string, fields: Record<string, unknown>): void {
  upsertAgent({ name, system_prompt: 'x', config: { backend: 'claude' } });
  writeFileSync(agentConfig(name), JSON.stringify({ ...stored(name), ...fields }));
}

test('the level is read back by the details and the list, kept by a save that omits it, and lowered when sent', () => {
  const name = 'cu-roundtrip';
  for (const level of ['write', 'read', 'off'] as const) {
    upsertAgent({ name, system_prompt: 'x', config: { backend: 'claude', computer_use: level } });
    assert.equal(getAgent(name)?.computer_use, level);
    assert.equal(listed(name)?.computer_use, level);
    // A save that does not mention it keeps it, as for the other preserved keys.
    upsertAgent({ name, system_prompt: 'x', config: { backend: 'claude' } });
    assert.equal(getAgent(name)?.computer_use, level);
  }
});

test('an agent that never had it is off', () => {
  upsertAgent({ name: 'cu-never', system_prompt: 'x', config: { backend: 'claude' } });
  assert.equal(getAgent('cu-never')?.computer_use, 'off');
  assert.equal(listed('cu-never')?.computer_use, 'off');
});

test('the migration: applications allowed one by one become "read", never "write"', () => {
  assert.equal(storedComputerUse({ computer_use: true, computer_use_apps: ['Notes'] }), 'read');
  assert.equal(storedComputerUse({ computer_use: true, computer_use_apps: [{ app: 'Notes', mode: 'foreground' }] }), 'read');
  assert.equal(storedComputerUse({ computer_use: true, computer_use_apps: [{ app: 'Notes', mode: 'background' }] }), 'read');
  assert.equal(storedComputerUse({ computer_use: true, computer_use_apps: [], computer_use_all_apps: true }), 'read');
  assert.equal(storedComputerUse({ computer_use: true, computer_use_apps: [] }), 'off', 'on, with nothing allowed: it could do nothing');
  assert.equal(storedComputerUse({ computer_use: false, computer_use_apps: ['Notes'] }), 'off');
  assert.equal(storedComputerUse({ computer_use_apps: ['Notes'], computer_use_all_apps: true }), 'off');
  for (const nonsense of ['yes', 1, null, {}, 'WRITE']) assert.equal(storedComputerUse({ computer_use: nonsense }), 'off', String(nonsense));
});

test('a former agent reads as migrated at once, and its next save writes the level and drops the retired fields', () => {
  const former = {
    computer_use: true, computer_use_apps: [{ app: 'Notes', mode: 'foreground' }], computer_use_mode: 'background',
    computer_use_all_apps: false, computer_use_excluded_apps: ['Slack'],
  };
  formerAgent('cu-former', former);
  assert.equal(getAgent('cu-former')?.computer_use, 'read');
  assert.equal(listed('cu-former')?.computer_use, 'read');

  upsertAgent({ name: 'cu-former', system_prompt: 'x', config: { backend: 'claude' } });
  assert.equal(stored('cu-former').computer_use, 'read', 'a save that does not name the level keeps the migrated one');

  formerAgent('cu-former-patched', former);
  patchAgentConfig('cu-former-patched', { directives: 'be brief' });
  assert.equal(stored('cu-former-patched').computer_use, 'read');

  for (const name of ['cu-former', 'cu-former-patched']) {
    for (const key of ['computer_use_apps', 'computer_use_mode', 'computer_use_all_apps', 'computer_use_excluded_apps']) {
      assert.equal(key in stored(name), false, `${name}: ${key}`);
    }
  }
});

test('the commands that only look are a closed list', () => {
  for (const command of ['status', 'screenshot', 'cursor_position', 'list_windows', 'wait', 'wait_for', 'a11y_tree']) assert.equal(isReadingCommand(command), true, command);
  for (const command of ['move', 'click', 'type', 'key', 'scroll', 'focus_window', 'open_app', 'a11y_action', 'minimize_timon', 'added_later']) {
    assert.equal(isReadingCommand(command), false, command);
  }
});

test('computer_use_machine is read back by the details and the list, kept by a save that omits it, and cleared by null', () => {
  const name = 'cu-machine-roundtrip';
  const save = (config: Partial<AgentConfig>) => upsertAgent({ name, system_prompt: 'x', config: { backend: 'claude', computer_use: 'write', ...config } });
  save({});
  assert.equal(getAgent(name)?.computer_use_machine, null, 'absent = this machine');
  save({ computer_use_machine: 'dev-mac' });
  assert.equal(getAgent(name)?.computer_use_machine, 'dev-mac');
  assert.equal(listed(name)?.computer_use_machine, 'dev-mac');
  save({});
  assert.equal(getAgent(name)?.computer_use_machine, 'dev-mac', 'a save without the key keeps it');
  save({ computer_use_machine: null });
  assert.equal(getAgent(name)?.computer_use_machine, null, 'null points the agent back at its own machine');
  assert.equal(listed(name)?.computer_use_machine, null);
});

test('patchAgentConfig sets and clears computer_use_machine', () => {
  const name = 'cu-machine-patch';
  upsertAgent({ name, system_prompt: 'x', config: { backend: 'claude' } });
  assert.equal(patchAgentConfig(name, { computer_use_machine: 'dev-mac' }).computer_use_machine, 'dev-mac');
  assert.equal(patchAgentConfig(name, { computer_use: 'write' }).computer_use_machine, 'dev-mac', 'an unrelated patch keeps it');
  assert.equal(patchAgentConfig(name, { computer_use_machine: '' }).computer_use_machine, null);
});
