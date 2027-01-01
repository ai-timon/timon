/**
 * Cross-project digest: which projects count as dormant, and when an
 * `objectives.md` is still the untouched template.
 */
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOME = mkdtempSync(join(tmpdir(), 'timon-global-digest-'));
process.env.TIMON_HOME = HOME;

const { dbApi, db } = await import('./db.js');
const { buildGlobalDigest, isObjectivesPlaceholder, seedObjectives } = await import('./global-digest.js');

const OBJECTIVES_FILE = join(HOME, 'memory', 'objectives.md');
const PLACEHOLDER = '- (to fill in)';
const LEGACY_PLACEHOLDER = '- (\u00e0 remplir)';
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

function project(slug: string, status: string, daysAgo: number | null): void {
  dbApi.upsertProject(slug, { status, last_activity: daysAgo === null ? null : NOW - daysAgo * DAY });
}

beforeEach(() => {
  db.prepare('DELETE FROM projects').run();
  rmSync(OBJECTIVES_FILE, { force: true });
});

after(() => {
  try { db.close(); } catch { /* already closed */ }
  rmSync(HOME, { recursive: true, force: true });
});

test('dormant counts only the active projects without recent activity', () => {
  project('hot', 'active', 1);
  project('stale', 'active', 90);
  project('never-used', 'active', null);
  project('old-archived', 'archived', 200);
  project('recent-archived', 'archived', 2);
  project('on-hold', 'paused', 5);

  assert.match(buildGlobalDigest(NOW), /\+ 2 dormant project\(s\)/);
});

test('archived and paused projects alone produce no dormant line', () => {
  project('hot', 'active', 1);
  project('old-archived', 'archived', 200);
  project('on-hold', 'paused', 90);

  const digest = buildGlobalDigest(NOW);
  assert.match(digest, /## Hot projects/);
  assert.doesNotMatch(digest, /dormant/);
});

test('an empty file and the seeded template are placeholders', () => {
  assert.equal(isObjectivesPlaceholder(''), true);
  assert.equal(isObjectivesPlaceholder(' \n\n'), true);

  seedObjectives();
  const template = readFileSync(OBJECTIVES_FILE, 'utf8');
  assert.equal(isObjectivesPlaceholder(template), true);
  // The callers strip the comments themselves before asking.
  assert.equal(isObjectivesPlaceholder(template.replace(/<!--[\s\S]*?-->/g, '').trim()), true);
  assert.equal(isObjectivesPlaceholder(template.replace(/\n/g, '\r\n')), true);
  assert.equal(buildGlobalDigest(NOW), '');
});

for (const placeholder of [PLACEHOLDER, LEGACY_PLACEHOLDER]) {
  const name = placeholder === PLACEHOLDER ? 'current' : 'legacy French';

  test(`${name} placeholder: true while nothing else is written`, () => {
    assert.equal(isObjectivesPlaceholder(placeholder), true);
    assert.equal(isObjectivesPlaceholder(`# My objectives\n\n${placeholder}\n`), true);
    assert.equal(
      isObjectivesPlaceholder(`# My objectives\n\n## Life\n${placeholder}\n\n## Projects\n${placeholder}\n`),
      true,
    );
  });

  test(`${name} placeholder: a real objective above it makes the file filled`, () => {
    const filled = `# My objectives\n\n- Ship version 1 before June\n${placeholder}\n`;
    assert.equal(isObjectivesPlaceholder(filled), false);
    assert.equal(isObjectivesPlaceholder(`- Reach 100 customers ${placeholder}`), false);

    dbApi.upsertProject('hot', { status: 'active', last_activity: NOW });
    writeFileSync(OBJECTIVES_FILE, filled);
    assert.match(buildGlobalDigest(NOW), /## Your objectives\n- Ship version 1 before June/);
  });
}

test('objectives written as headings only are not a placeholder', () => {
  assert.equal(isObjectivesPlaceholder('# My objectives\n\n## Ship version 1\n## Reach 100 customers'), false);
});
