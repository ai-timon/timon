/**
 * The regions this interface declares for an agent driving the screen: what is not listed is closed, and what asks
 * for a right or an answer is closed by name. The desktop app enforces them (desktop/src/computer-use-timon-surface.test.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  accessOfIsland, accessOfPanel, accessOfRoute, accessOfWidget, COMPUTER_ACCESS_ATTRIBUTE, COMPUTER_GUARD_PROPS, computerAccess, PERSON_ONLY,
} from './computer-access';

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), 'utf8');

test('a page is open only by its exact path', () => {
  assert.equal(accessOfRoute('/'), 'act');
  assert.equal(accessOfRoute('/kanban'), 'act');
  assert.equal(accessOfRoute('/kanban/'), 'act');
  assert.equal(accessOfRoute('/chat'), 'see');
  for (const closed of ['/kanban/pipelines', '/pipelines', '/secrets', '/settings', '/marketplace', '/mcp', '/profile', '/license', '/triggers', '/terminal',
    '/chat/other', '/a-plugin-nobody-reviewed', '/constructor', '/__proto__', null]) {
    assert.equal(accessOfRoute(closed), 'none', String(closed));
  }
});

test('files, terminals, browsers, secrets and unknown contents stay closed', () => {
  assert.equal(accessOfIsland('@timon/missions:chat'), 'see');
  for (const type of ['@timon/files-widget:file', '@timon/terminal-web:session', '@timon/browser-embedded:view', '@timon/missions:egress', 'acme:thing', 'toString']) {
    assert.equal(accessOfIsland(type), 'none', type);
  }
  assert.equal(accessOfWidget('plugin:@timon/missions:recent'), 'act');
  assert.equal(accessOfWidget('plugin:@timon/missions:Missions'), 'act');
  assert.equal(accessOfWidget('plugin:projects:overview'), 'act');
  assert.equal(accessOfWidget('plugin:kanban:todo'), 'see');
  for (const id of ['plugin:@timon/missions:secrets', 'plugin:@timon/missions:egress', 'plugin:files-widget:Files', 'plugin:mcp-widget:mcp', 'plugin:git:Git',
    'plugin:docker-supervision:docker', 'plugin:acme:card', 'plugin:acme', 'projects', 'plugin:constructor:x']) {
    assert.equal(accessOfWidget(id), 'none', id);
  }
});

test('a dialog or a menu is never clicked: seen for a few packages, closed otherwise', () => {
  assert.equal(accessOfPanel('kanban'), 'see');
  assert.equal(accessOfPanel('acme'), 'none');
  assert.equal(accessOfPanel(null), 'none');
});

test('the desktop app reads the names this file writes', () => {
  const surface = read('..', 'desktop', 'src', 'computer-use-timon-surface.ts');
  const guard = read('..', 'desktop', 'src', 'preload.cts');
  assert.ok(surface.includes(`TIMON_ACCESS_ATTRIBUTE = '${COMPUTER_ACCESS_ATTRIBUTE}'`));
  assert.ok(guard.includes(`ATTRIBUTE = '${COMPUTER_ACCESS_ATTRIBUTE}'`));
  assert.ok(guard.includes(`getAttribute('data-computer-guard') === '${COMPUTER_GUARD_PROPS['data-computer-guard']}'`));
  assert.deepEqual(PERSON_ONLY, computerAccess('none'));
});

test('what grants a right, answers for the person or takes a secret is marked for the person only', () => {
  const marked: Record<string, string> = {
    'src/app/chat/chat-client.tsx': 'data-perm-id={perm.request_id}\n      {...PERSON_ONLY}',
    'src/components/chat/waiting-card-dock.tsx': '{...PERSON_ONLY}\n      data-waiting-card',
    'src/components/chat/layout-proposal-card.tsx': '<div\n          {...PERSON_ONLY}',
    'src/components/chat/elicitation-card.tsx': '<div\n      {...PERSON_ONLY}',
    'src/components/chat/command-request-card.tsx': '<div\n          {...PERSON_ONLY}',
    'src/components/chat/secret-request-card.tsx': '<div\n      {...PERSON_ONLY}',
    'src/components/chat/secret-opening-card.tsx': '<div\n      {...PERSON_ONLY}',
    'src/components/chat/fence-grant-card.tsx': '<div\n      {...PERSON_ONLY}',
    'src/components/chat/permission-mode-menu.tsx': 'data-testid="permission-mode-trigger"\n          {...PERSON_ONLY}',
    'src/components/agent-editor/permission-mode-field.tsx': '<div {...PERSON_ONLY}',
    'src/components/task-approval-section.tsx': '<div {...PERSON_ONLY} data-task-approval',
  };
  for (const [file, mark] of Object.entries(marked)) assert.ok(read(file).includes(mark), file);
});
