import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArchiveError, extractTarGz, extractZip, installRaw, type IdentityProbe } from './archive.js';
import { buildTarGzWithModes, buildZip } from './archive-fixtures.js';

const posix = process.platform !== 'win32';
const scratch = () => mkdtempSync(join(tmpdir(), 'timon-archive-'));
function archiveFile(bytes: Buffer, name: string): string {
  const file = join(scratch(), name);
  writeFileSync(file, bytes);
  return file;
}
const rejects = async (run: () => Promise<void>, code: string) => assert.rejects(run, (err: unknown) => err instanceof ArchiveError && err.code === code, code);

test('tar.gz: layout is kept (nothing stripped) and only the executable bit survives', async () => {
  const dest = join(scratch(), 'out');
  const file = archiveFile(buildTarGzWithModes([
    { path: 'dist-package/', type: '5', mode: 0o755 },
    { path: 'dist-package/cursor-agent', data: '#!/bin/sh\n', mode: 0o755 },
    { path: 'dist-package/node', data: 'ELF', mode: 0o755 },
    { path: 'dist-package/index.js', data: 'x', mode: 0o666 },
  ]), 'a.tar.gz');
  await extractTarGz(file, dest);
  assert.equal(readFileSync(join(dest, 'dist-package', 'cursor-agent'), 'utf8'), '#!/bin/sh\n');
  if (posix) {
    assert.equal(statSync(join(dest, 'dist-package', 'cursor-agent')).mode & 0o777, 0o755);
    assert.equal(statSync(join(dest, 'dist-package', 'index.js')).mode & 0o777, 0o644, 'a world-writable file does not stay so');
  }
});

test('tar.gz: traversal, absolute paths, links and devices are refused, and nothing escapes', async () => {
  const base = scratch();
  const cases: Array<[string, Parameters<typeof buildTarGzWithModes>[0], string]> = [
    ['dotdot', [{ path: '../evil', data: 'x' }], 'unsafe-path'],
    ['nested dotdot', [{ path: 'a/../../evil', data: 'x' }], 'unsafe-path'],
    ['absolute', [{ path: '/etc/evil', data: 'x' }], 'unsafe-path'],
    ['backslash', [{ path: '..\\evil', data: 'x' }], 'unsafe-path'],
    ['drive', [{ path: 'C:evil', data: 'x' }], 'unsafe-path'],
    ['symlink', [{ path: 'link', type: '2', link: '/etc/passwd' }], 'link'],
    ['hardlink', [{ path: 'link', type: '1', link: 'ok' }], 'link'],
    ['device', [{ path: 'dev', type: '3' }], 'link'],
  ];
  for (const [label, files, code] of cases) {
    const dest = join(base, label.replaceAll(' ', '-'));
    await rejects(() => extractTarGz(archiveFile(buildTarGzWithModes(files), 'x.tar.gz'), dest), code);
  }
  assert.equal(existsSync(join(base, 'evil')), false);
});

/** The four links of the macOS build of Mistral Vibe (a PyInstaller bundle), as published. */
const FRAMEWORK: Parameters<typeof buildTarGzWithModes>[0] = [
  { path: 'vibe-acp', data: 'launcher', mode: 0o755 },
  { path: '_internal/Python.framework/Versions/3.12/Python', data: 'libpython', mode: 0o755 },
  { path: '_internal/Python.framework/Versions/3.12/Resources/Info.plist', data: 'plist' },
  { path: '_internal/Python', type: '2', link: 'Python.framework/Versions/3.12/Python' },
  { path: '_internal/Python.framework/Python', type: '2', link: 'Versions/Current/Python' },
  { path: '_internal/Python.framework/Resources', type: '2', link: 'Versions/Current/Resources' },
  { path: '_internal/Python.framework/Versions/Current', type: '2', link: '3.12' },
];

test('tar.gz: relative links that stay inside the bundle are kept (macOS framework layout)', { skip: !posix }, async () => {
  const dest = join(scratch(), 'out');
  await extractTarGz(archiveFile(buildTarGzWithModes(FRAMEWORK), 'v.tar.gz'), dest);
  const fw = join(dest, '_internal', 'Python.framework');
  assert.ok(lstatSync(join(fw, 'Versions', 'Current')).isSymbolicLink());
  assert.equal(readlinkSync(join(fw, 'Versions', 'Current')), '3.12');
  assert.equal(readFileSync(join(dest, '_internal', 'Python'), 'utf8'), 'libpython', 'a link through another link resolves');
  assert.equal(readFileSync(join(fw, 'Resources', 'Info.plist'), 'utf8'), 'plist');
  // `../` first, then names: the shape a sibling folder takes.
  const up = join(scratch(), 'up');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    { path: 'lib/real.so', data: 'so' },
    { path: 'bin/lib.so', type: '2', link: '../lib/real.so' },
  ]), 'u.tar.gz'), up);
  assert.equal(readFileSync(join(up, 'bin', 'lib.so'), 'utf8'), 'so');
});

/** One PAX record, its length counted in UTF-8 bytes (itself included) as POSIX asks. */
function paxEntry(body: string): string {
  let n = Buffer.byteLength(body) + 3;
  while (Buffer.byteLength(`${n} ${body}\n`) !== n) n += 1;
  return `${n} ${body}\n`;
}

test('tar.gz: a long link target in a PAX record is read', { skip: !posix }, async () => {
  const target = `${'d'.repeat(60)}/${'e'.repeat(60)}/file`;
  const dest = join(scratch(), 'out');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    { path: target, data: 'deep' },
    { path: 'PaxHeader', type: 'x', data: paxEntry(`linkpath=${target}`) },
    { path: 'short', type: '2', link: 'ignored-by-pax' },
  ]), 'p.tar.gz'), dest);
  assert.equal(readlinkSync(join(dest, 'short')), target);
});

test('tar.gz: a non-ASCII PAX path is read without its trailing newline', async () => {
  const dest = join(scratch(), 'out');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    { path: 'PaxHeader', type: 'x', data: paxEntry('path=docs/caf\u00e9.txt') },
    { path: 'ignored-by-pax', data: 'menu' },
  ]), 'p.tar.gz'), dest);
  assert.deepEqual(readdirSync(dest), ['docs']);
  assert.deepEqual(readdirSync(join(dest, 'docs')), ['caf\u00e9.txt']);
  assert.equal(readFileSync(join(dest, 'docs', 'caf\u00e9.txt'), 'utf8'), 'menu');
});

test('tar.gz: a PAX record that follows a non-ASCII one is found', async () => {
  const commented = join(scratch(), 'out');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    { path: 'PaxHeader', type: 'x', data: paxEntry('comment=привіт') + paxEntry('path=docs/real.txt') },
    { path: 'ignored-by-pax', data: 'x' },
  ]), 'c.tar.gz'), commented);
  assert.deepEqual(readdirSync(commented), ['docs']);
  assert.deepEqual(readdirSync(join(commented, 'docs')), ['real.txt']);

  // In copy mode the link holds what its target holds, so this runs on Windows too.
  const linked = join(scratch(), 'out');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    { path: 'docs/target.txt', data: 'target' },
    { path: 'PaxHeader', type: 'x', data: paxEntry('path=docs/caf\u00e9.txt') + paxEntry('linkpath=target.txt') },
    { path: 'ignored-by-pax', type: '2', link: 'ignored-by-pax' },
  ]), 'l.tar.gz'), linked, undefined, 'copy');
  assert.deepEqual(readdirSync(join(linked, 'docs')).sort(), ['caf\u00e9.txt', 'target.txt']);
  assert.equal(readFileSync(join(linked, 'docs', 'caf\u00e9.txt'), 'utf8'), 'target');
});

test('tar.gz: a malformed PAX record ends the block, and the header name is kept', async () => {
  const cases: Array<[string, string]> = [
    ['no space', 'path=evil'],
    ['zero length', '0 path=evil\n'],
    ['not only digits', '13x path=evil\n'],
    ['shorter than its own prefix', '2 path=evil\n'],
    ['past the end', '99 path=evil\n'],
    ['no newline at the end', '13 path=evil!'],
  ];
  for (const [label, data] of cases) {
    const dest = join(scratch(), 'out');
    await extractTarGz(archiveFile(buildTarGzWithModes([
      { path: 'PaxHeader', type: 'x', data },
      { path: 'kept', data: 'x' },
    ]), 'm.tar.gz'), dest);
    assert.deepEqual(readdirSync(dest), ['kept'], label);
  }
});

test('tar.gz: links that could leave the folder, or be written through, are refused', async () => {
  const base = scratch();
  const cases: Array<[string, Parameters<typeof buildTarGzWithModes>[0], string]> = [
    // An absolute target, on either system.
    ['absolute', [{ path: 'l', type: '2', link: '/etc/passwd' }], 'link'],
    ['drive', [{ path: 'l', type: '2', link: 'C:/Windows' }], 'link'],
    // Out by `..`, from the root and from a sub-folder.
    ['dotdot', [{ path: 'l', type: '2', link: '../outside' }], 'link'],
    ['nested dotdot', [{ path: 'a/b/l', type: '2', link: '../../../outside' }], 'link'],
    // The root itself, and tricks in the target string.
    ['root itself', [{ path: 'a/l', type: '2', link: '..' }], 'link'],
    ['dot', [{ path: 'l', type: '2', link: '.' }], 'link'],
    ['backslash', [{ path: 'l', type: '2', link: '..\\outside' }], 'link'],
    ['empty', [{ path: 'l', type: '2', link: '' }], 'link'],
    // A chain: `l1` points to `c` (shallower than its own name), so `l1/../../../evil` resolves inside on paper and
    // outside for the system.
    ['chain escape', [
      { path: 'c/', type: '5' },
      { path: 'a/b/l1', type: '2', link: '../../c' },
      { path: 'a/b/l2', type: '2', link: 'l1/../../../evil' },
    ], 'link'],
    ['climb after a name', [{ path: 'sub/', type: '5' }, { path: 'l', type: '2', link: 'sub/../sub' }], 'link'],
    // Written through a link: a file below it, before or after it in the archive, and a link below a link.
    ['file through link', [{ path: 'sub/', type: '5' }, { path: 'd', type: '2', link: 'sub' }, { path: 'd/evil', data: 'x' }], 'unsafe-path'],
    ['file then link', [{ path: 'sub/', type: '5' }, { path: 'd/evil', data: 'x' }, { path: 'd', type: '2', link: 'sub' }], 'unsafe-path'],
    ['link through link', [{ path: 'sub/', type: '5' }, { path: 'd', type: '2', link: 'sub' }, { path: 'd/l', type: '2', link: '../x' }], 'link'],
    ['same name twice', [{ path: 'f', data: 'x' }, { path: 'f', type: '2', link: 'g' }], 'unsafe-path'],
  ];
  for (const [label, files, code] of cases) {
    const dest = join(base, label.replaceAll(' ', '-'));
    await assert.rejects(
      () => extractTarGz(archiveFile(buildTarGzWithModes(files), 'x.tar.gz'), dest, undefined, 'symlink'),
      (err: unknown) => err instanceof ArchiveError && err.code === code,
      `${label}: ${code}`,
    );
  }
  assert.equal(existsSync(join(base, 'evil')), false);
  assert.equal(existsSync(join(base, 'outside')), false);
  if (posix) {
    // The file written "through" `d` landed in a real folder, never in `sub`.
    assert.equal(existsSync(join(base, 'file-through-link', 'sub', 'evil')), false);
    assert.equal(existsSync(join(base, 'link-through-link', 'sub', 'l')), false);
  }
});

test('tar.gz: a loop of links is refused', { skip: !posix }, async () => {
  const loop = buildTarGzWithModes([{ path: 'a', type: '2', link: 'b' }, { path: 'b', type: '2', link: 'a' }]);
  await rejects(() => extractTarGz(archiveFile(loop, 'l.tar.gz'), join(scratch(), 'o'), undefined, 'symlink'), 'link');
});

test('tar.gz: where links cannot be made (Windows), each one becomes a copy of its target', async () => {
  const dest = join(scratch(), 'out');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    ...FRAMEWORK,
    { path: 'up', type: '2', link: '_internal' },
    { path: 'dangling', type: '2', link: 'nowhere' },
  ]), 'c.tar.gz'), dest, undefined, 'copy');
  const fw = join(dest, '_internal', 'Python.framework');
  assert.equal(readFileSync(join(dest, '_internal', 'Python'), 'utf8'), 'libpython');
  assert.equal(readFileSync(join(fw, 'Versions', 'Current', 'Resources', 'Info.plist'), 'utf8'), 'plist');
  assert.equal(readFileSync(join(fw, 'Resources', 'Info.plist'), 'utf8'), 'plist');
  assert.equal(lstatSync(join(fw, 'Versions', 'Current')).isDirectory(), true);
  assert.equal(readFileSync(join(dest, 'up', 'Python'), 'utf8'), 'libpython', 'a folder is copied once its own links are in place');
  if (posix) assert.equal(statSync(join(fw, 'Python')).mode & 0o777, 0o755);
  assert.equal(existsSync(join(dest, 'dangling')), false, 'a dangling link is skipped');

  // The copies count against the same budget: a link cannot multiply a big file past the limit.
  const many = buildTarGzWithModes([
    { path: 'big', data: Buffer.alloc(30_000, 1) },
    { path: 'c1', type: '2', link: 'big' },
    { path: 'c2', type: '2', link: 'big' },
  ]);
  await rejects(() => extractTarGz(archiveFile(many, 'm.tar.gz'), join(scratch(), 'o'), { maxExpandedBytes: 70_000, maxEntries: 100 }, 'copy'), 'too-large');
  // And the refusals hold in this mode too.
  const out = buildTarGzWithModes([{ path: 'l', type: '2', link: '../outside' }]);
  await rejects(() => extractTarGz(archiveFile(out, 'o.tar.gz'), join(scratch(), 'o'), undefined, 'copy'), 'link');
});

test('tar.gz: a link to a folder above it is refused in both modes, even reached through another link', async () => {
  const modes = ['symlink', 'copy'] as const;
  for (const mode of modes) {
    // Spelled as an ancestor: refused before anything is placed.
    const self = buildTarGzWithModes([{ path: '_internal/sub/', type: '5' }, { path: '_internal/sub/self', type: '2', link: '..' }]);
    await rejects(() => extractTarGz(archiveFile(self, 's.tar.gz'), join(scratch(), 'o'), undefined, mode), 'link');
  }
  if (!posix) return;
  // `l -> a`, then `a/b/x -> ../../l`: no string says ancestor, the disk does (`x` is the folder `a` above it).
  const viaLink = buildTarGzWithModes([
    { path: 'a/b/', type: '5' },
    { path: 'l', type: '2', link: 'a' },
    { path: 'a/b/x', type: '2', link: '../../l' },
  ]);
  await rejects(() => extractTarGz(archiveFile(viaLink, 'v.tar.gz'), join(scratch(), 'o'), undefined, 'symlink'), 'link');
  // Copied, the two links wait on each other: both are skipped, nothing copies itself.
  const dest = join(scratch(), 'o');
  await extractTarGz(archiveFile(viaLink, 'v.tar.gz'), dest, undefined, 'copy');
  assert.equal(existsSync(join(dest, 'l')), false);
  assert.equal(existsSync(join(dest, 'a', 'b', 'x')), false);
});

test('tar.gz: two spellings of one name are refused on every system, whatever the disk', async () => {
  const nfc = 'caf\u00e9';
  const nfd = 'cafe\u0301';
  const cases: Array<[string, Parameters<typeof buildTarGzWithModes>[0], string]> = [
    ['case', [{ path: 'a/', type: '5' }, { path: 'A/f', data: 'x' }], 'unsafe-path'],
    ['case, files', [{ path: 'Readme', data: 'x' }, { path: 'README', data: 'y' }], 'unsafe-path'],
    ['unicode form', [{ path: `${nfc}/`, type: '5' }, { path: `${nfd}/f`, data: 'x' }], 'unsafe-path'],
    // The reviewed case: on APFS, NTFS, vfat or ext4 casefold `../A` is `a` itself, which the string checks call
    // another folder. Refused here on a disk that compares bytes too: the check does not ask which disk it is.
    ['link to its folder by case', [{ path: 'a/', type: '5' }, { path: 'a/x', type: '2', link: '../A' }], 'link'],
    ['link by unicode form', [{ path: `${nfc}/f`, data: 'x' }, { path: 'l', type: '2', link: `${nfd}/f` }], 'link'],
    // The link entry comes first: its target is checked once every entry is known.
    ['link before its target', [{ path: 'l', type: '2', link: 'LIB' }, { path: 'lib/', type: '5' }], 'link'],
  ];
  for (const mode of ['symlink', 'copy'] as const) {
    if (mode === 'symlink' && !posix) continue;
    for (const [label, files, code] of cases) {
      const dest = join(scratch(), 'o');
      await assert.rejects(
        () => extractTarGz(archiveFile(buildTarGzWithModes(files), 'x.tar.gz'), dest, undefined, mode),
        (err: unknown) => err instanceof ArchiveError && err.code === code,
        `${mode}, ${label}: ${code}`,
      );
      assert.equal(existsSync(join(dest, 'a', 'x', 'x')), false, `${mode}, ${label}: nothing copied into itself`);
    }
  }
  // Same spelling twice is no collision, and one name spelled two ways in two folders is two paths.
  const dest = join(scratch(), 'o');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    { path: 'lib/', type: '5' }, { path: 'lib/', type: '5' }, { path: 'lib/f', data: 'x' }, { path: 'l', type: '2', link: 'lib/f' },
    { path: 'a/Readme', data: 'r' }, { path: 'b/README', data: 'R' },
  ]), 'same.tar.gz'), dest, undefined, 'copy');
  assert.equal(readFileSync(join(dest, 'l'), 'utf8'), 'x');
  assert.equal(readFileSync(join(dest, 'a', 'Readme'), 'utf8'), 'r');
  assert.equal(readFileSync(join(dest, 'b', 'README'), 'utf8'), 'R');
});

/**
 * Stands for a disk that folds names, on any disk: `dest/B` is made beforehand as another way to reach `dest/a`,
 * exactly what `A` is on a folding volume. The spelling check cannot see it (`B` is no spelling of `a`), so only
 * the identity check stands between `a/x -> ../B` and an endless tree.
 */
function destWithFoldedRoute(): string {
  const dest = join(scratch(), 'o');
  mkdirSync(dest);
  // A junction needs no privilege on Windows; elsewhere the type is ignored.
  symlinkSync(join(dest, 'a'), join(dest, 'B'), 'junction');
  return dest;
}
const FOLDED_TRAP: Parameters<typeof buildTarGzWithModes>[0] = [{ path: 'a/', type: '5' }, { path: 'a/x', type: '2', link: '../B' }];

test('tar.gz: a link that reaches its own folder by a route the strings miss is refused by identity', async () => {
  for (const mode of ['symlink', 'copy'] as const) {
    if (mode === 'symlink' && !posix) continue;
    const dest = destWithFoldedRoute();
    await rejects(() => extractTarGz(archiveFile(buildTarGzWithModes(FOLDED_TRAP), 'x.tar.gz'), dest, undefined, mode), 'link');
    // Linked, the refused link stays in the discarded partial folder; copied, nothing may have been copied into itself.
    if (mode === 'copy') assert.equal(existsSync(join(dest, 'a', 'x')), false, 'nothing copied into itself');
  }
});

test('tar.gz: a link target the disk cannot identify refuses the archive (no usable inode, or stat failing)', async () => {
  const noInode: IdentityProbe = (path) => ({ ...statSync(path, { bigint: true }), ino: 0n });
  const failing: IdentityProbe = () => { throw Object.assign(new Error('EIO: i/o error, stat'), { code: 'EIO' }); };
  for (const mode of ['symlink', 'copy'] as const) {
    if (mode === 'symlink' && !posix) continue;
    for (const [label, probe] of [['ino 0', noInode], ['stat error', failing]] as const) {
      // The reviewed hole: names that fold, a volume without identity. Refused, never waved through.
      const dest = destWithFoldedRoute();
      await rejects(() => extractTarGz(archiveFile(buildTarGzWithModes(FOLDED_TRAP), 'x.tar.gz'), dest, undefined, mode, probe), 'link');
      if (mode === 'copy') assert.equal(existsSync(join(dest, 'a', 'x')), false, `${label}: nothing copied into itself`);
      // The reviewed archive itself, `a/` + `a/x -> ../A`, on that volume: the spelling check refuses it first.
      const folded = join(scratch(), 'o');
      await rejects(() => extractTarGz(archiveFile(buildTarGzWithModes([
        { path: 'a/', type: '5' }, { path: 'a/x', type: '2', link: '../A' },
      ]), 'A.tar.gz'), folded, undefined, mode, probe), 'link');
      assert.equal(existsSync(join(folded, 'a', 'x')), false, `${label}: no link to its own folder`);
      // Fail-closed for every link that reaches something, a legitimate framework included.
      await assert.rejects(
        () => extractTarGz(archiveFile(buildTarGzWithModes(FRAMEWORK), 'f.tar.gz'), join(scratch(), 'o'), undefined, mode, probe),
        (err: unknown) => err instanceof ArchiveError && err.code === 'link',
        `${mode}, ${label}: framework`,
      );
    }
    // An archive without links never asks the disk who a file is.
    const plain = join(scratch(), 'o');
    await extractTarGz(archiveFile(buildTarGzWithModes([{ path: 'bin/agent', data: 'x', mode: 0o755 }]), 'p.tar.gz'), plain, undefined, mode, failing);
    assert.equal(readFileSync(join(plain, 'bin', 'agent'), 'utf8'), 'x');
  }
});

test('tar.gz: GNU long name and long link records are read', { skip: !posix }, async () => {
  const deep = `${'d'.repeat(70)}/${'e'.repeat(70)}`;
  const dest = join(scratch(), 'out');
  await extractTarGz(archiveFile(buildTarGzWithModes([
    { path: '././@LongLink', type: 'L', data: `${deep}/file\0` },
    { path: 'cut-name', data: 'deep' },
    { path: '././@LongLink', type: 'K', data: `${deep}/file\0` },
    { path: 'short', type: '2', link: 'cut-link' },
  ]), 'k.tar.gz'), dest, undefined, 'symlink');
  assert.equal(readFileSync(join(dest, ...deep.split('/'), 'file'), 'utf8'), 'deep');
  assert.equal(readlinkSync(join(dest, 'short')), `${deep}/file`);
  // A long target is held to the same rules as a short one.
  const out = buildTarGzWithModes([{ path: '././@LongLink', type: 'K', data: `../${deep}\0` }, { path: 'l', type: '2', link: 'ok' }]);
  await rejects(() => extractTarGz(archiveFile(out, 'o.tar.gz'), join(scratch(), 'o'), undefined, 'symlink'), 'link');
});

test('tar.gz: limits cut a bomb and a flood; garbage is "corrupt"', async () => {
  const dest = join(scratch(), 'o');
  const big = archiveFile(buildTarGzWithModes([{ path: 'big', data: Buffer.alloc(100_000, 1) }]), 'b.tar.gz');
  await rejects(() => extractTarGz(big, dest, { maxExpandedBytes: 50_000, maxEntries: 10 }), 'too-large');
  const many = archiveFile(buildTarGzWithModes([{ path: 'a', data: '1' }, { path: 'b', data: '2' }, { path: 'c', data: '3' }]), 'm.tar.gz');
  await rejects(() => extractTarGz(many, join(scratch(), 'o'), { maxExpandedBytes: 1e6, maxEntries: 2 }), 'too-many-entries');
  await rejects(() => extractTarGz(archiveFile(Buffer.from('not a gzip'), 'g.tar.gz'), join(scratch(), 'o')), 'corrupt');
});

test('zip: stored and deflated entries extract, unix modes kept, directories made', async () => {
  const dest = join(scratch(), 'out');
  const file = archiveFile(buildZip([
    { path: 'dist/', data: '' },
    { path: 'dist/agent', data: 'program', unixMode: 0o755 },
    { path: 'dist/notes.txt', data: 'a'.repeat(5000), unixMode: 0o666 },
    { path: 'dist/raw.bin', data: 'stored', stored: true },
  ]), 'a.zip');
  await extractZip(file, dest);
  assert.equal(readFileSync(join(dest, 'dist', 'agent'), 'utf8'), 'program');
  assert.equal(readFileSync(join(dest, 'dist', 'notes.txt'), 'utf8').length, 5000);
  assert.equal(readFileSync(join(dest, 'dist', 'raw.bin'), 'utf8'), 'stored');
  if (posix) assert.equal(statSync(join(dest, 'dist', 'agent')).mode & 0o777, 0o755);
});

test('zip: Windows separators are read as folders, traversal and links are refused', async () => {
  const dest = join(scratch(), 'out');
  await extractZip(archiveFile(buildZip([{ path: 'dist-package\\cursor-agent.cmd', data: '@echo off' }]), 'w.zip'), dest);
  assert.equal(readFileSync(join(dest, 'dist-package', 'cursor-agent.cmd'), 'utf8'), '@echo off');

  const base = scratch();
  await rejects(() => extractZip(archiveFile(buildZip([{ path: '../evil', data: 'x' }]), 'a.zip'), join(base, 'a')), 'unsafe-path');
  await rejects(() => extractZip(archiveFile(buildZip([{ path: '..\\evil', data: 'x' }]), 'b.zip'), join(base, 'b')), 'unsafe-path');
  await rejects(() => extractZip(archiveFile(buildZip([{ path: '/abs', data: 'x' }]), 'c.zip'), join(base, 'c')), 'unsafe-path');
  await rejects(() => extractZip(archiveFile(buildZip([{ path: 'l', data: '/etc/passwd', symlink: true }]), 'd.zip'), join(base, 'd')), 'link');
  await rejects(() => extractZip(archiveFile(buildZip([{ path: 'e', data: 'x', encrypted: true }]), 'e.zip'), join(base, 'e')), 'unsupported');
  await rejects(() => extractZip(archiveFile(Buffer.from('not a zip at all, long enough to scan for a directory'), 'f.zip'), join(base, 'f')), 'corrupt');
  assert.equal(existsSync(join(base, 'evil')), false);
});

test('zip: two spellings of one name are refused on every system, before anything is written', async () => {
  const nfc = 'caf\u00e9';
  const nfd = 'cafe\u0301';
  const cases: Array<[string, Parameters<typeof buildZip>[0]]> = [
    ['case, files', [{ path: 'Readme', data: 'x' }, { path: 'README', data: 'y' }]],
    ['unicode form, files', [{ path: `${nfc}.txt`, data: 'x' }, { path: `${nfd}.txt`, data: 'y' }]],
    ['case, folder then file', [{ path: 'a/', data: '' }, { path: 'A/f', data: 'x' }]],
    // Folders no entry names: `a/B` and `A/b` would merge on a folding disk.
    ['case, implicit folders', [{ path: 'a/B/x', data: 'x' }, { path: 'A/b/y', data: 'y' }]],
    ['unicode form, implicit folders', [{ path: `${nfc}/x`, data: 'x' }, { path: `${nfd}/y`, data: 'y' }]],
    ['backslash spelling', [{ path: 'dist\\agent', data: 'x' }, { path: 'DIST/other', data: 'y' }]],
  ];
  for (const [label, files] of cases) {
    const dest = join(scratch(), 'o');
    await rejects(() => extractZip(archiveFile(buildZip(files), 'x.zip'), dest), 'unsafe-path');
    assert.deepEqual(readdirSync(dest), [], `${label}: nothing written`);
  }
  // Same spelling twice is no collision, and one name spelled two ways in two folders is two paths.
  const dest = join(scratch(), 'o');
  await extractZip(archiveFile(buildZip([
    { path: 'lib/', data: '' }, { path: 'lib/', data: '' }, { path: 'lib/f', data: 'x' },
    { path: 'a/Readme', data: 'r' }, { path: 'b/README', data: 'R' },
  ]), 'same.zip'), dest);
  assert.equal(readFileSync(join(dest, 'lib', 'f'), 'utf8'), 'x');
  assert.equal(readFileSync(join(dest, 'a', 'Readme'), 'utf8'), 'r');
  assert.equal(readFileSync(join(dest, 'b', 'README'), 'utf8'), 'R');
});

test('zip: an entry cannot inflate past its declared size, nor the archive past the limit', async () => {
  const lying = buildZip([{ path: 'f', data: 'a'.repeat(4000) }]);
  // Declared size in the central directory shrunk to 10 bytes.
  const at = lying.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  lying.writeUInt32LE(10, at + 24);
  await rejects(() => extractZip(archiveFile(lying, 'l.zip'), join(scratch(), 'o')), 'too-large');
  const honest = archiveFile(buildZip([{ path: 'f', data: 'a'.repeat(4000) }]), 'h.zip');
  await rejects(() => extractZip(honest, join(scratch(), 'o'), { maxExpandedBytes: 1000, maxEntries: 10 }), 'too-large');
});

/** Rewrites fields of the first central directory entry. */
function patchCentral(zip: Buffer, patch: { host?: number; mode?: number; flags?: number; compressedBy?: number }): Buffer {
  const at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  if (patch.host !== undefined) zip.writeUInt8(patch.host, at + 5);
  if (patch.mode !== undefined) zip.writeUInt32LE((patch.mode << 16) >>> 0, at + 38);
  if (patch.flags !== undefined) zip.writeUInt16LE(patch.flags, at + 8);
  if (patch.compressedBy !== undefined) zip.writeUInt32LE(zip.readUInt32LE(at + 20) + patch.compressedBy, at + 20);
  return zip;
}

test('zip: Unix modes written by macOS (host 19) count like those of Unix (host 3)', async () => {
  for (const host of [3, 19]) {
    const dest = join(scratch(), 'o');
    await extractZip(archiveFile(patchCentral(buildZip([{ path: 'agent', data: '#!/bin/sh\n' }]), { host, mode: 0o100755 }), 'm.zip'), dest);
    assert.equal(readFileSync(join(dest, 'agent'), 'utf8'), '#!/bin/sh\n');
    if (posix) assert.equal(statSync(join(dest, 'agent')).mode & 0o777, 0o755, `host ${host}`);
    // Symbolic link, fifo, character device, block device, socket.
    for (const mode of [0o120777, 0o010644, 0o020644, 0o060644, 0o140755]) {
      const refused = join(scratch(), 'o');
      const file = archiveFile(patchCentral(buildZip([{ path: 'l', data: '/etc/passwd' }]), { host, mode }), 'l.zip');
      await rejects(() => extractZip(file, refused), 'link');
      assert.deepEqual(readdirSync(refused), [], `host ${host}, mode ${mode.toString(8)}: nothing written`);
    }
  }
});

test('zip: an end record signature inside the comment is not taken for the record', async () => {
  const zip = buildZip([{ path: 'f', data: 'hello' }]);
  const comment = Buffer.alloc(64);
  comment.writeUInt32LE(0x06054b50, 8);
  zip.writeUInt16LE(comment.length, zip.length - 2);
  const dest = join(scratch(), 'o');
  await extractZip(archiveFile(Buffer.concat([zip, comment]), 'c.zip'), dest);
  assert.equal(readFileSync(join(dest, 'f'), 'utf8'), 'hello');
});

test('zip: a directory or an entry out of bounds, and strong encryption, are refused', async () => {
  const files = [{ path: 'f', data: 'a'.repeat(4000) }];
  // One byte too many is enough: the entry would read into the directory, the directory into its end record.
  await rejects(() => extractZip(archiveFile(patchCentral(buildZip(files), { compressedBy: 1 }), 'e.zip'), join(scratch(), 'o')), 'corrupt');
  const wide = buildZip(files);
  wide.writeUInt32LE(wide.readUInt32LE(wide.length - 10) + 1, wide.length - 10);
  await rejects(() => extractZip(archiveFile(wide, 'd.zip'), join(scratch(), 'o')), 'corrupt');
  await rejects(() => extractZip(archiveFile(patchCentral(buildZip(files), { flags: 0x40 }), 's.zip'), join(scratch(), 'o')), 'unsupported');
});

test('a file that cannot be read rejects instead of raising an uncaught error', async () => {
  await rejects(() => extractTarGz(join(scratch(), 'absent.tar.gz'), join(scratch(), 'o')), 'corrupt');
  // The zip is opened once for its directory, then again per entry: it goes away in between, as the limits are read.
  const file = archiveFile(buildZip([{ path: 'f', data: 'a'.repeat(4000) }]), 'gone.zip');
  const limits = {
    maxExpandedBytes: 10_000,
    get maxEntries() {
      if (existsSync(file)) renameSync(file, `${file}.moved`);
      return 10;
    },
  };
  await rejects(() => extractZip(file, join(scratch(), 'o'), limits), 'corrupt');
});

test('raw program: installed under its own basename, executable', () => {
  const src = archiveFile(Buffer.from('#!/bin/sh\n'), 'download');
  const dest = join(scratch(), 'bin');
  const path = installRaw(src, dest, './sub/agent');
  assert.equal(path, join(dest, 'agent'));
  if (posix) assert.equal(statSync(path).mode & 0o777, 0o755);
  assert.throws(() => installRaw(src, dest, '..'), ArchiveError);
});
