import test from 'node:test';
import assert from 'node:assert/strict';

import { humanizeTool } from './humanize-tool';

const testsLabel = humanizeTool('Bash', 'npm test -- some.test.ts');
const searchLabel = humanizeTool('Bash', 'grep -rn foo src');

test('npm test piped into grep is described as a test run, not a search', () => {
  const label = humanizeTool(
    'Bash',
    'cd /repo/orchestrator && for s in 1 2; do NODE_ENV=test npm test -- --test-shard=$s/2 2>&1 | grep -E "^not ok" | cut -c1-230; done',
  );
  assert.equal(label, testsLabel);
  assert.notEqual(label, searchLabel);
});

test('a real search is still described as a search', () => {
  assert.equal(humanizeTool('Bash', 'rg foo src | head -20'), searchLabel);
});

test('a grep that only filters another command does not make it a search', () => {
  assert.notEqual(humanizeTool('Bash', 'git log --oneline | grep fix'), searchLabel);
});

test('words in a filter after a pipe do not pick the label', () => {
  const stopLabel = humanizeTool('Bash', 'pkill -f vite');
  const buildLabel = humanizeTool('Bash', 'npx tsc --noEmit');
  const repoLabel = humanizeTool('Bash', 'git status');
  assert.equal(humanizeTool('Bash', 'npm test 2>&1 | grep -E "kill|rm -rf"'), testsLabel);
  assert.equal(humanizeTool('Bash', 'npm test -- a.test.ts | grep "docker compose up"'), testsLabel);
  assert.equal(humanizeTool('Bash', 'git log --oneline | grep tsc'), repoLabel);
  assert.notEqual(humanizeTool('Bash', 'git log | grep kill'), stopLabel);
  assert.equal(humanizeTool('Bash', 'npx tsc --noEmit 2>&1 | grep -c error'), buildLabel);
});

test('a pipe into xargs kill is still a stop', () => {
  assert.equal(humanizeTool('Bash', 'pgrep -f vite | xargs kill'), humanizeTool('Bash', 'pkill -f vite'));
});

test('a file tool names the last segment, whatever the separator', () => {
  const cases: Array<[path: string, name: string]> = [
    ['/srv/app/server.ts', 'server.ts'],
    ['/srv/app/', 'app'],
    ['C:\\Projects\\app\\server.ts', 'server.ts'],
    ['C:\\Projects\\app\\', 'app'],
    ['C:/Projects\\src/index.ts', 'index.ts'],
    ['C:\\Projects\\app\\/', 'app'],
    ['\\\\host\\share\\notes.md', 'notes.md'],
    ['server.ts', 'server.ts'],
  ];
  for (const tool of ['Read', 'Edit', 'Write', 'NotebookEdit']) {
    // Guards the comparisons below: the label must really carry the name.
    assert.ok(humanizeTool(tool, 'server.ts')!.includes('server.ts'));
    for (const [path, name] of cases) {
      assert.equal(humanizeTool(tool, path), humanizeTool(tool, name), `${tool} ${path}`);
    }
  }
});

test('a root path never yields an empty name', () => {
  assert.equal(humanizeTool('Read', 'C:\\'), humanizeTool('Read', 'C:'));
  assert.ok(humanizeTool('Read', '/')!.includes('/'));
  assert.ok(humanizeTool('Read', '\\')!.includes('\\'));
});

test('a command run in a container is described like the command itself', () => {
  const cases: Array<[wrapped: string, inner: string]> = [
    // Boolean flags do not take the service name as their value.
    ['docker compose exec -T app pytest', 'pytest'],
    ['docker compose exec -T app pytest tests/unit', 'pytest tests/unit'],
    ['docker compose exec -it web npm test', 'npm test'],
    ['docker compose exec -i -t web npm test', 'npm test'],
    ['docker compose exec --no-TTY web git status', 'git status'],
    ['docker exec --privileged -d mybox git status', 'git status'],
    ['docker exec --interactive --tty mybox git status', 'git status'],
    ["docker exec -i mybox sh -c 'my-script'", "sh -c 'my-script'"],
    // Flags that do take a value, separate, attached or clustered.
    ['docker compose exec -u root -w /app web git status', 'git status'],
    ['docker compose exec --user root --index 2 web git status', 'git status'],
    ['docker compose exec --user=root --workdir=/app web git status', 'git status'],
    ['docker exec -uroot -eCI=1 mybox git status', 'git status'],
    ['docker exec -itu root mybox git status', 'git status'],
    ['docker exec --env-file .env --detach-keys ctrl-x mybox git status', 'git status'],
    ['docker exec -e NOTE="two words" mybox git status', 'git status'],
    // No flag at all, and a project name before `exec`.
    ['docker compose exec web git status', 'git status'],
    ['docker compose -p demo exec -T web git status', 'git status'],
    // The inner command keeps its own flags.
    ['docker compose exec web my-tool -u root', 'my-tool -u root'],
  ];
  for (const [wrapped, inner] of cases) {
    assert.equal(humanizeTool('Bash', wrapped), humanizeTool('Bash', inner), wrapped);
  }
});

test('a container command without an inner command keeps the container label', () => {
  const containerLabel = humanizeTool('Bash', 'docker exec web');
  assert.equal(humanizeTool('Bash', 'docker exec -u root web'), containerLabel);
  assert.equal(humanizeTool('Bash', 'docker run --rm alpine true'), containerLabel);
});
