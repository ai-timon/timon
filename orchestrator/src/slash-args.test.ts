import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const claudeHome = mkdtempSync(join(process.env.TIMON_HOME as string, 'claude-home-'));
process.env.CLAUDE_CONFIG_DIR = claudeHome;

const commands = join(claudeHome, 'commands');
mkdirSync(commands, { recursive: true });
writeFileSync(join(commands, 'all.md'), 'ALL=<$ARGUMENTS>\n');
writeFileSync(join(commands, 'pos.md'), 'ONE=<$1> TWO=<$2>\n');
writeFileSync(join(commands, 'mixed.md'), 'TWO=<$2> ALL=<$ARGUMENTS> ONE=<$1> AGAIN=<$ARGUMENTS>\n');
writeFileSync(join(commands, 'edges.md'), 'KEPT=<$ARGUMENTSX $10 $0> NINE=<$9>\n');

const { expandSlashCommand } = await import('./slash.js');

/** The processed command body, without the instruction wrapped around it. */
async function expandBody(message: string): Promise<string> {
  const { expanded, skill } = await expandSlashCommand(message);
  assert.ok(skill, `${message} should resolve to a command`);
  const body = /<command id="[^"]+">\n([\s\S]*)\n<\/command>/.exec(expanded);
  assert.ok(body, 'the command body should be wrapped');
  return body[1]!;
}

for (const special of ['$$100', '$&', '$`', "$'"]) {
  test(`${special} in the arguments is inserted literally`, async () => {
    assert.equal(await expandBody(`/all cost ${special} now`), `ALL=<cost ${special} now>`);
    assert.equal(await expandBody(`/pos ${special} b`), `ONE=<${special}> TWO=<b>`);
  });
}

test('placeholders typed in the arguments are not expanded again', async () => {
  assert.equal(await expandBody('/all Fix $1 and $9'), 'ALL=<Fix $1 and $9>');
  assert.equal(await expandBody('/all explain $ARGUMENTS'), 'ALL=<explain $ARGUMENTS>');
  assert.equal(await expandBody('/pos $2 $ARGUMENTS'), 'ONE=<$2> TWO=<$ARGUMENTS>');
});

test('the placeholders of the template are all replaced', async () => {
  assert.equal(await expandBody('/pos a b c'), 'ONE=<a> TWO=<b>');
  assert.equal(await expandBody('/mixed a b'), 'TWO=<b> ALL=<a b> ONE=<a> AGAIN=<a b>');
});

test('missing arguments leave nothing behind', async () => {
  assert.equal(await expandBody('/pos a'), 'ONE=<a> TWO=<>');
  assert.equal(await expandBody('/mixed'), 'TWO=<> ALL=<> ONE=<> AGAIN=<>');
});

test('what only looks like a placeholder stays as written', async () => {
  assert.equal(await expandBody('/edges a'), 'KEPT=<$ARGUMENTSX $10 $0> NINE=<>');
});
