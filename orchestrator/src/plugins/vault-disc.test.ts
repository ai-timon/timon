import '../test-home.js';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs, { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { day10, isRealDay, nameDay, resolveCreated } from '../../../plugins/vault/src/vault-disc-dates.js';
import {
  closeVaultDiscWatchers,
  getVaultDisc,
  inferType,
  mineLinks,
  paraDirs,
  paraFolder,
  parseFrontmatter,
} from '../../../plugins/vault/src/vault-disc.js';
import { useTimon } from '../../../plugins/vault/src/timon.js';
import { systemApi } from '../../tests/helpers/system-api.js';

const api = await systemApi('vault');

/** Writes a vault and makes it the only configured one; `suffix` ends its root. */
function useVault(files: Record<string, string>, suffix = ''): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'timon-vault-disc-')));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), content);
  }
  const root = dir + suffix;
  const vault = { id: 'v', name: 'V', path: root, root, exclude: ['archive/old'] };
  useTimon({ ...api, vault: { ...api.vault, configuredVaults: () => [vault] } });
  return dir;
}

// On Linux a recursive watcher left open keeps the process alive.
after(() => closeVaultDiscWatchers());

test('isRealDay refuses Templater placeholders and impossible days', () => {
  assert.equal(isRealDay('2026-08-23'), true);
  assert.equal(isRealDay('{{date:YYY'), false);
  assert.equal(isRealDay('2026-02-31'), false);
  assert.equal(isRealDay('2026-13-01'), false);
});

test('day10 ignores a non-calendar date', () => {
  assert.equal(day10('2026-08-23'), '2026-08-23');
  assert.equal(day10('{{date:YYYY-MM-DD}}'), '');
});

test('nameDay only takes a date at the head of the file', () => {
  assert.equal(nameDay('2026-08-23'), '2026-08-23');
  assert.equal(nameDay('2026-08-23 Kickoff'), '2026-08-23');
  assert.equal(nameDay('Q3 2026-08-23 review'), '');
});

test('resolveCreated favours the frontmatter, then the name', () => {
  assert.equal(resolveCreated({ created: '2026-01-02' }, '2026-08-23.md', 0, 0).source, 'frontmatter');
  assert.equal(resolveCreated({}, '2026-08-23 note', 0, 0).source, 'filename');
  assert.equal(resolveCreated({}, 'hello', 1_700_000_000_000, 1_700_000_000_000).source, 'stamp');
  assert.equal(resolveCreated({}, 'hello', 0, 0).source, 'none');
});

test('paraFolder / paraDirs respect the date buckets', () => {
  assert.equal(paraFolder('index.md'), '(vault root)');
  assert.equal(paraFolder('journal/2026-08-26.md'), 'journal');
  assert.deepEqual(paraDirs('journal/2026-08/2026-08-26.md'), ['2026-08']);
  assert.deepEqual(paraDirs('journal/2026-08/2026-08-26.md', true), []);
});

test('paraFolder remonte perso hors de wiki', () => {
  assert.equal(paraFolder('wiki/perso/surpoids/glp1-traitement.md'), 'perso');
  assert.equal(paraFolder('wiki/topics/grepai.md'), 'wiki');
  assert.equal(paraFolder('wiki/idees/mail-watch.md'), 'wiki');
  assert.equal(paraFolder('wiki/people/tristan.md'), 'wiki');
  assert.equal(paraFolder('wiki/index.md'), 'wiki');
  // A file at the root of wiki/, not a folder: do not promote.
  assert.equal(paraFolder('wiki/projects.md'), 'wiki');
  assert.deepEqual(paraDirs('wiki/perso/surpoids/glp1-traitement.md'), ['surpoids']);
  assert.deepEqual(paraDirs('wiki/topics/grepai.md'), ['topics']);
  assert.deepEqual(paraDirs('wiki/index.md'), []);
});

test('each project is its own root group', () => {
  assert.equal(paraFolder('wiki/projects/timon/_index.md'), 'timon');
  assert.equal(paraFolder('wiki/projects/example-project/notes/dune.md'), 'example-project');
  assert.deepEqual(paraDirs('wiki/projects/timon/_index.md'), []);
  assert.deepEqual(paraDirs('wiki/projects/example-project/notes/dune.md'), ['notes']);
  // A note set directly in projects/: no folder of its own, it stays in the bucket.
  assert.equal(paraFolder('wiki/projects/prestashop-modules.md'), 'projects');
  assert.deepEqual(paraDirs('wiki/projects/prestashop-modules.md'), []);
});

test('parseFrontmatter lit tags tableau et aliases liste', () => {
  const { fm, body } = parseFrontmatter('---\ntags: [timon, vault]\naliases:\n  - disc\n---\ncorps');
  assert.deepEqual(fm.tags, ['timon', 'vault']);
  assert.deepEqual(fm.aliases, ['disc']);
  assert.equal(body.trim(), 'corps');
});

test('mineLinks ignores fences and resolves heading refs', () => {
  const body = [
    'voir [[timon-memoire#Recall]]',
    '',
    '```',
    '[[faux-lien]]',
    '```',
    '',
    '[note](wiki/topics/kanban.md)',
  ].join('\n');
  assert.deepEqual(mineLinks(body, { person: '[[Ada]]' }), [
    'timon-memoire',
    'wiki/topics/kanban.md',
    'Ada',
  ]);
});

test('inferType reads the named folder, not the date bucket', () => {
  assert.equal(inferType({ type: 'person' }, 'x.md', [], '', () => false), 'person');
  assert.equal(inferType({}, 'journal/2026-08-26.md', ['daily-note'], '', () => false), 'daily');
  assert.equal(
    inferType({}, 'wiki/projects/timon/_index.md', [], '', () => false),
    'timon',
  );
});

test('a note with an uppercase extension is linked by its name', () => {
  useVault({
    'Guide.MD': '# Guide',
    'docs/Setup.MD': '# Setup',
    'index.md': '[[Guide]] [[docs/Setup]] [guide](Guide.MD)',
  });
  const disc = getVaultDisc();
  const at = (id: string) => disc.nodes.findIndex((n) => n.id === id);
  assert.equal(disc.stats.unresolved, 0);
  assert.equal(disc.nodes[at('Guide.MD')]?.label, 'Guide');
  assert.equal(disc.nodes[at('docs/Setup.MD')]?.label, 'Setup');
  const weight = (a: number, b: number) =>
    disc.edges.find((e) => (e.s === a && e.t === b) || (e.s === b && e.t === a))?.w;
  // The wikilink and the Markdown link both reach the same note.
  assert.equal(weight(at('index.md'), at('Guide.MD')), 2);
  assert.equal(weight(at('index.md'), at('docs/Setup.MD')), 1);
});

test('a vault root with a trailing separator gives vault-relative ids', () => {
  for (const suffix of new Set(['', '/', sep])) {
    useVault({ 'a.md': '# a', 'notes/b.md': '# b', 'archive/old/c.md': '# c' }, suffix);
    const disc = getVaultDisc();
    assert.deepEqual(disc.nodes.map((n) => n.id).sort(), ['a.md', 'notes/b.md'], `root ending in "${suffix}"`);
    assert.equal(disc.nodes.find((n) => n.id === 'notes/b.md')?.folder, 'notes');
  }
});

test('a failing watcher is closed, drops the cache and is opened again', (t) => {
  class FakeWatcher extends EventEmitter {
    closed = 0;
    close(): void { this.closed++; }
    unref(): this { return this; }
  }
  const opened: FakeWatcher[] = [];
  t.mock.method(fs, 'watch', () => {
    const watcher = new FakeWatcher();
    opened.push(watcher);
    return watcher;
  });
  // The module under test imports `watch` by name: refresh that binding.
  syncBuiltinESMExports();
  t.after(() => {
    closeVaultDiscWatchers();
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });

  const dir = useVault({ 'a.md': '# a' });
  assert.equal(getVaultDisc().stats.nodes, 1);
  writeFileSync(join(dir, 'b.md'), '# b');
  assert.equal(getVaultDisc().stats.nodes, 1, 'served from the cache');
  assert.equal(opened.length, 1);

  assert.doesNotThrow(() => opened[0]!.emit('error', Object.assign(new Error('watch'), { code: 'ENOSPC' })));
  assert.equal(opened[0]!.closed, 1);
  assert.equal(getVaultDisc().stats.nodes, 2, 'read again from the disk');
  assert.equal(opened.length, 2);

  // A late error of the first watcher leaves its replacement alone.
  opened[0]!.emit('error', new Error('late'));
  assert.equal(opened[1]!.closed, 0);
  getVaultDisc();
  assert.equal(opened.length, 2);
});
