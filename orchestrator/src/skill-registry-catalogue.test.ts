/**
 * Catalogue scan: a plugin recorded several times for one install folder is
 * listed once, and a skill folder linked into a skills directory is listed.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const claudeHome = mkdtempSync(join(process.env.TIMON_HOME as string, 'claude-home-'));
process.env.CLAUDE_CONFIG_DIR = claudeHome;
const { describeSkill, listAllSkills, parseFrontmatter } = await import('./skill-registry.js');

function writeSkill(dir: string, description: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), `---\ndescription: ${description}\n---\n\n# Skill\n`);
}

test('a plugin recorded once per project, with one installPath, lists its skills once', () => {
  const install = join(claudeHome, 'plugins', 'cache', 'market', 'cf', '1.0.4');
  writeSkill(join(install, 'skills', 'deploy'), 'Deploy');
  writeSkill(join(install, 'skills', 'logs'), 'Logs');
  const other = join(claudeHome, 'plugins', 'cache', 'market', 'cf', '1.0.5');
  writeSkill(join(other, 'skills', 'extra'), 'Extra');
  const entry = (installPath: string, scope: string) => ({ scope, installPath, version: '1' });
  mkdirSync(join(claudeHome, 'plugins'), { recursive: true });
  writeFileSync(join(claudeHome, 'plugins', 'installed_plugins.json'), JSON.stringify({
    version: 2,
    plugins: {
      'cf@market': [entry(install, 'user'), entry(install, 'local'), entry(install, 'local'), entry(other, 'local')],
    },
  }));

  const ids = listAllSkills().filter((e) => e.source === 'plugin').map((e) => e.id).sort();
  assert.deepEqual(ids, ['cf:deploy', 'cf:extra', 'cf:logs']);
});

test('a skill folder reached through a symlink is listed; a dangling link is not', (t) => {
  const repo = mkdtempSync(join(process.env.TIMON_HOME as string, 'skill-repo-'));
  writeSkill(join(repo, 'linked-skill'), 'Kept in its own repository');
  const skills = join(claudeHome, 'skills');
  mkdirSync(skills, { recursive: true });
  try {
    symlinkSync(join(repo, 'linked-skill'), join(skills, 'linked-skill'), 'junction');
    symlinkSync(join(repo, 'gone'), join(skills, 'dangling'), 'junction');
  } catch {
    t.skip('symbolic links are not permitted on this host');
    return;
  }

  const ids = listAllSkills({ includePlugins: false }).filter((e) => e.source === 'claude-user').map((e) => e.id);
  assert.ok(ids.includes('linked-skill'), ids.join(','));
  assert.ok(!ids.includes('dangling'));
});

test('a plugin skill present in two cache folders is listed twice, the second one shadowed', () => {
  const a = join(claudeHome, 'plugins', 'cache', 'market-a', 'fd', '1.0.0');
  const b = join(claudeHome, 'plugins', 'cache', 'market-b', 'fd', '2.0.0');
  writeSkill(join(a, 'skills', 'frontend-design'), 'A');
  writeSkill(join(b, 'skills', 'frontend-design'), 'B');
  const entry = (installPath: string) => ({ scope: 'user', installPath, version: '1' });
  writeFileSync(join(claudeHome, 'plugins', 'installed_plugins.json'), JSON.stringify({
    version: 2,
    plugins: { 'fd@market-a': [entry(a)], 'fd@market-b': [entry(b)] },
  }));

  const rows = listAllSkills().filter((e) => e.source === 'plugin' && e.id === 'fd:frontend-design');
  assert.equal(rows.length, 2);
  assert.equal(rows.filter((e) => !e.shadowed).length, 1, 'exactly one copy wins the id');
});

test('a skill without a frontmatter description is described by its whole first paragraph', () => {
  const write = (id: string, content: string): void => {
    mkdirSync(join(claudeHome, 'skills', id), { recursive: true });
    writeFileSync(join(claudeHome, 'skills', id, 'SKILL.md'), content);
  };
  write('wrapped', '# Wrapped\n\nPublishes a branch once the person\r\nhas said it may go.\r\n\r\nA second paragraph.\n');
  write('long', `# Long\n\n${'word '.repeat(300)}\n`);
  write('bare', '# Bare\n\n## Only headings\n');
  const description = (id: string): string | undefined => listAllSkills().find((e) => e.id === id)?.description;

  assert.equal(description('wrapped'), 'Publishes a branch once the person has said it may go.');
  assert.equal(description('long')?.length, 500);
  assert.ok(description('long')?.endsWith('…'));
  assert.equal(description('bare'), '');
});

/** Writes one file per scanner: a Timon skill, a Claude skill, a Claude command. */
function writeInEverySource(id: string, content: string): void {
  for (const root of [join(process.env.TIMON_HOME as string, 'skills'), join(claudeHome, 'skills')]) {
    mkdirSync(join(root, id), { recursive: true });
    writeFileSync(join(root, id, 'SKILL.md'), content);
  }
  mkdirSync(join(claudeHome, 'commands'), { recursive: true });
  writeFileSync(join(claudeHome, 'commands', `${id}.md`), content);
}

const EVERY_FORMAT = ['claude-cmd', 'claude-skill', 'timon'];

test('a YAML comment in the frontmatter is not taken for the title', () => {
  writeInEverySource('commented', '---\n# Generated skill\ndescription: Does it\n---\n\n# Real Title\n');
  writeInEverySource('untitled', '---\n# Generated skill\ndescription: Does it\n---\n\nNo heading here.\n');
  const titles = (id: string): string[][] => listAllSkills({ includePlugins: false })
    .filter((e) => e.id === id).map((e) => [e.format, e.title]).sort();

  assert.deepEqual(titles('commented'), EVERY_FORMAT.map((format) => [format, 'Real Title']));
  assert.deepEqual(titles('untitled'), EVERY_FORMAT.map((format) => [format, 'untitled']));
});

test('a block scalar description is described by the body, never by its YAML marker', () => {
  const markers = ['>', '|', '>-', '|-', '>+', '|+'];
  const file = (marker: string): string =>
    `---\nname: Block\ndescription: ${marker}\n  Folded text.\n---\n\n# Block\n\nFirst paragraph\nof the body.\n\nSecond.\n`;
  markers.forEach((marker, i) => writeInEverySource(`block-${i}`, file(marker)));
  const all = listAllSkills({ includePlugins: false });

  markers.forEach((marker, i) => {
    assert.deepEqual(
      all.filter((e) => e.id === `block-${i}`).map((e) => [e.format, e.description]).sort(),
      EVERY_FORMAT.map((format) => [format, 'First paragraph of the body.']),
      marker,
    );
    assert.equal(describeSkill(file(marker)), 'First paragraph of the body.', marker);
  });
});

test('a block scalar marker with an indentation indicator is not a description either', () => {
  const file = (value: string): string =>
    `---\nname: Block\ndescription: ${value}\n  Folded text.\n---\n\n# Block\n\nFirst paragraph\nof the body.\n\nSecond.\n`;
  for (const marker of ['>2', '|2', '|2-', '>2+', '>-2', '|+2']) {
    assert.equal(describeSkill(file(marker)), 'First paragraph of the body.', marker);
  }
  // Not a valid block scalar header: kept as the text it is.
  for (const text of ['>foo', '>0', '|22', '>+-']) {
    assert.equal(describeSkill(file(text)), text);
  }
});

test('only a matching pair of quotes around a frontmatter value is removed', () => {
  const description = (value: string): string | undefined =>
    parseFrontmatter(`---\ndescription: ${value}\n---\n\nBody.\n`).fm.description;

  assert.equal(description('Runs "npm test"'), 'Runs "npm test"');
  assert.equal(description('"Quick" checks'), '"Quick" checks');
  assert.equal(description('"'), '"');
  assert.equal(description('"hello"'), 'hello');
  assert.equal(description("'hello'"), 'hello');
  assert.equal(description('" hello "'), 'hello');
  assert.equal(description('""'), '');
  assert.equal(parseFrontmatter('---\nname: "hello\'\n---\n').fm.name, '"hello\'');
});
