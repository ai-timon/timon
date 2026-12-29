/**
 * The computer-use method reaches only an agent the `timon-computer` server is handed to, and every
 * tool it names is one that server really exposes: a method citing a missing tool would send the
 * agent after it.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { buildPromptSegments, upsertAgent, loadConfig } = await import('./agent.js');
await import('../tests/helpers/claude-provider.js');
const { getBackend } = await import('./backends/index.js');
const { registerDialect, registerProfile } = await import('./backends/registry.js');
const { COMPUTER_METHOD_TOOLS, computerUseSection } = await import('./computer-use-method.js');
const { setTimonAccess, TIMON_ACCESS_LEVELS } = await import('./computer-use/timon-access.js');
type Dialect = import('./backends/types.js').Dialect;
type ComputerUseLevel = import('./computer-use/level.js').ComputerUseLevel;

const OWNER = 'preamble-computer-use-test';
const noTools: Dialect = {
  defaultCmd: 'echo',
  persistentProcess: false,
  finishMissionOnExit: false,
  sessionResumable: true,
  sessionStore: 'global',
  permissionModel: 'none',
  rateLimitReporting: 'none',
  hostedConnectors: false,
  capabilities: { worktree: false, timonMcp: false, attachments: false },
  async buildSpawn(_opts, profile) { return { cmd: profile.cmd, args: [], initialStdin: null }; },
  writeUserInput() { /* one-shot */ },
  parseLine() { return []; },
  extractSessionId() { return null; },
};
registerDialect(OWNER, 'computer-no-tools', noTools);
registerProfile(OWNER, { id: 'computer-no-tools', dialect: 'computer-no-tools', label: 'No tools', custom: true, defaultModel: null, models: [] });

function preambleFor(backend: string, computerUse: ComputerUseLevel): string {
  const name = `computer-preamble-${backend}-${computerUse}`;
  upsertAgent({ name, system_prompt: 'Witness.', config: { backend, skills: [], mcp_servers: [], memory_scope: 'NONE' } });
  const segments = buildPromptSegments(name, { ...loadConfig(name), computer_use: computerUse }, getBackend(backend));
  const segment = segments.find((s) => s.id === 'preamble');
  assert.ok(segment, 'the preamble segment exists');
  return segment.body;
}

test('an agent with read and write access gets the method in its preamble', () => {
  const text = preambleFor('claude', 'write');
  assert.ok(text.includes(computerUseSection('write')), 'the whole method, from its single source');
  assert.match(text, /## Computer use/);
  assert.match(text, /computer_open_app/);
  assert.match(text, /Never `open` in the shell/);
});

test('an agent with read access is told it only looks, and never how to act', () => {
  const text = preambleFor('claude', 'read');
  assert.ok(text.includes(computerUseSection('read')));
  assert.match(text, /never act on it/);
  assert.match(text, /`computer_read_only`/);
  for (const acting of ['computer_open_app', 'computer_actions', 'computer_a11y_action']) assert.ok(!text.includes(acting), acting);
});

test('an agent without computer use never reads the method', () => {
  const text = preambleFor('claude', 'off');
  assert.doesNotMatch(text, /## Computer use/);
  assert.doesNotMatch(text, /computer_open_app/);
});

test('a backend without Timon\'s servers gets no method: it has no computer tools', () => {
  assert.doesNotMatch(preambleFor('computer-no-tools', 'write'), /computer_/);
});

test('every computer tool the method names is one the computer MCP server exposes', () => {
  const server = readFileSync(fileURLToPath(new URL('../bin/computer-mcp.mjs', import.meta.url)), 'utf8');
  const exposed = new Set([...server.matchAll(/\{ name: '(computer_[a-z0-9_]+)'/g)].map((m) => m[1]));
  assert.ok(exposed.size > 10, 'the tool list of the server was read');
  const texts = [computerUseSection('read'), ...TIMON_ACCESS_LEVELS.map((level) => computerUseSection('write', level))];
  const named = new Set(texts.flatMap((text) => [...text.matchAll(/`(computer_[a-z0-9_]+)`/g)].map((m) => m[1])));
  for (const tool of COMPUTER_METHOD_TOOLS) assert.ok(named.has(tool), `${tool} is listed and named in the method`);
  const refusals = new Set([
    'computer_read_only', 'computer_app_excluded', 'computer_screen_locked', 'computer_action_denied', 'computer_timon_page', 'computer_timon_protected',
  ]);
  for (const tool of named) {
    if (refusals.has(tool!)) continue;
    assert.ok(exposed.has(tool!), `${tool} is named by the method but the server does not expose it`);
  }
});

test('the method stays short, at every level of access to Timon', () => {
  for (const level of TIMON_ACCESS_LEVELS) {
    assert.ok(computerUseSection('write', level).split('\n').length <= 26, 'about twenty lines at most: it is read at every spawn');
  }
});

test('what an agent reads about Timon follows the level, off unless a person chose another', () => {
  assert.match(computerUseSection('write'), /you never act in Timon/);
  assert.match(preambleFor('claude', 'write'), /you never act in Timon/);
  assert.match(computerUseSection('write', 'protected'), /`computer_timon_protected` means tell them what to click/);
  assert.match(computerUseSection('write', 'full'), /never approve your own request there/);
  setTimonAccess('protected');
  try { assert.ok(preambleFor('claude', 'write').includes(computerUseSection('write', 'protected'))); } finally { setTimonAccess('off'); }
});

test('the method is system-neutral and carries the diff, background and driver guidance', () => {
  const text = computerUseSection('write');
  assert.doesNotMatch(text, /macOS|Windows|Linux/, 'no operating system is assumed');
  assert.match(text, /`unchanged`/);
  assert.match(text, /background/i);
  assert.match(text, /Cua driver/);
});

test('the marks description names the three systems and the unchanged read is documented', () => {
  const server = readFileSync(fileURLToPath(new URL('../bin/computer-mcp.mjs', import.meta.url)), 'utf8');
  assert.match(server, /\(80 by default\)\. Marks work on macOS, Windows and Linux alike/);
  assert.match(server, /"unchanged": true/);
});
