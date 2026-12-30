import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_BACKGROUND_COMMANDS,
  applyBackgroundRow,
  barCalls,
  endBackgroundCommands,
  isShellCommand,
} from './running-commands';

const system = (subtype: string, more: Record<string, unknown>) => ({ type: 'system', subtype, ...more });
const changed = (...ids: string[]) => system('background_tasks_changed', {
  tasks: ids.map((id) => ({ task_id: id, task_type: 'local_bash', description: `Run ${id}`, start_time: 1000 })),
});
const listed = (state: typeof NO_BACKGROUND_COMMANDS) => state.tasks.map((task) => task.taskId);

test('a shell command is known under the names the backends give it', () => {
  for (const name of ['Bash', 'bash', 'PowerShell']) assert.equal(isShellCommand(name), true, name);
  for (const name of ['Read', 'mcp__timon__mission_wait', undefined]) assert.equal(isShellCommand(name), false, String(name));
});

test('the bar keeps to the commands while the bubble shows the calls itself', () => {
  const read = { id: 'r', name: 'Read' };
  const bash = { id: 'b', name: 'Bash' };
  assert.deepEqual(barCalls([read, bash], true, []), [bash]);
  assert.deepEqual(barCalls([read], true, []), []);
  assert.deepEqual(barCalls([read, bash], false, []), [read, bash]);
});

test('a background command is listed beside the calls in flight, never twice', () => {
  const bash = { id: 'b', name: 'Bash' };
  const background = { id: 'bg', name: 'Bash' };
  assert.deepEqual(barCalls([], true, [background]), [background]);
  assert.deepEqual(barCalls([bash], true, [background, bash]), [bash, background]);
});

test('the list follows the CLI: started, listed, then gone when it ends', () => {
  let state = applyBackgroundRow(NO_BACKGROUND_COMMANDS, changed('one'));
  state = applyBackgroundRow(state, system('task_started', { task_id: 'one', task_type: 'local_bash', tool_use_id: 'toolu_1' }));
  assert.deepEqual(state.tasks, [{ taskId: 'one', description: 'Run one', startedAt: 1000 }]);
  assert.equal(state.toolUses.one, 'toolu_1');

  assert.deepEqual(listed(applyBackgroundRow(state, changed())), []);
  for (const end of [
    system('task_notification', { task_id: 'one', status: 'completed' }),
    system('task_notification', { task_id: 'one', status: 'stopped', reason: 'unfinished_at_resume' }),
    system('task_updated', { task_id: 'one', patch: { status: 'killed' } }),
  ]) {
    assert.deepEqual(listed(applyBackgroundRow(state, end)), []);
  }
});

test('an older row replayed never brings a finished command back', () => {
  let state = applyBackgroundRow(NO_BACKGROUND_COMMANDS, changed('one'));
  state = applyBackgroundRow(state, system('task_notification', { task_id: 'one', status: 'completed' }));
  assert.deepEqual(listed(applyBackgroundRow(state, changed('one'))), []);

  const gone = endBackgroundCommands(applyBackgroundRow(NO_BACKGROUND_COMMANDS, changed('two')));
  assert.deepEqual(listed(applyBackgroundRow(gone, changed('two', 'three'))), ['three']);
});

test('only shell tasks count, and a row that says nothing new keeps the same state', () => {
  const state = applyBackgroundRow(NO_BACKGROUND_COMMANDS, changed('one'));
  assert.equal(applyBackgroundRow(state, changed('one')), state);
  assert.equal(applyBackgroundRow(state, system('task_updated', { task_id: 'one', patch: { is_backgrounded: true } })), state);
  assert.equal(applyBackgroundRow(state, system('init', {})), state);
  assert.equal(endBackgroundCommands(NO_BACKGROUND_COMMANDS), NO_BACKGROUND_COMMANDS);
  const agents = system('background_tasks_changed', { tasks: [{ task_id: 'a', task_type: 'local_agent' }] });
  assert.deepEqual(listed(applyBackgroundRow(NO_BACKGROUND_COMMANDS, agents)), []);
});
