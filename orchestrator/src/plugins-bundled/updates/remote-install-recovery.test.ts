/**
 * An exception in the middle of `install()` (the installer deleted since the
 * download, a package tool that cannot be spawned, an unreadable package)
 * leaves a failed state the person can start again from, never `installing`,
 * which would refuse every update until the daemon restarts.
 *
 * No test here reads a disk or a home: every dependency is injected.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { UpdateStatus } from './checker.js';
import type { DownloadState, VerifiedOffer } from './download.js';
import { RemoteUpdater, type Downloader, type RemoteDeps } from './remote.js';

const SHA = 'a'.repeat(64);
const VERSION = '0.1.16';
const DEB = { key: 'linux-x64-deb', os: 'linux', arch: 'x64', format: 'deb', name: 'timon_0.1.16_amd64.deb', url: 'https://example.com/timon_0.1.16_amd64.deb', size: 10, sha256: SHA } as const;
const STATUS: UpdateStatus = {
  installed: '0.1.15', channel: 'beta', buildChannel: 'beta', channelSetting: 'auto', enabled: true, state: 'available', checkedAt: null,
  available: { version: VERSION, publishedAt: '2026-12-10T00:00:00Z', notes: '', notesUrl: 'https://example.com/notes', artifacts: [{ ...DEB }] },
  host: { os: 'linux', arch: 'x64' }, buildExpiresAt: null, releasesOverride: null,
};

class ReadyDownloader implements Downloader {
  starts = 0;
  private current: DownloadState = { phase: 'idle' };
  private file: { path: string; offer: VerifiedOffer } | null = null;
  state(): DownloadState { return this.current; }
  ready(): { path: string; offer: VerifiedOffer } | null { return this.file; }
  async start(offer: VerifiedOffer): Promise<DownloadState> {
    this.starts += 1;
    this.file = { path: `/home/ann/.timon/updates/${offer.version}/${offer.artifact.name}`, offer };
    this.current = { phase: 'ready', version: offer.version, name: offer.artifact.name, format: offer.artifact.format, total: offer.artifact.size };
    return this.current;
  }
  async cancel(): Promise<DownloadState> { return this.current; }
}

/** Makes one dependency throw until `repair()`: the retry then meets a healthy host. */
async function brokenHost(broken: Partial<RemoteDeps>): Promise<{ updater: RemoteUpdater; downloader: ReadyDownloader; repair: () => void }> {
  const downloader = new ReadyDownloader();
  const healthy: RemoteDeps = {
    platform: 'linux', arch: 'x64', home: '/home/ann/.timon',
    status: () => STATUS, installed: () => '0.1.15', missions: () => ({ live: 0, working: 0 }),
    packaged: () => true, packageRoot: async () => '/opt/Timon', isRoot: () => false,
    downloader, readVersion: () => VERSION, exists: () => true, hash: async () => SHA,
    install: async () => ({ status: 'installed' }),
    launchFinisher: async () => undefined,
  };
  const deps: RemoteDeps = { ...healthy, ...broken };
  const updater = new RemoteUpdater(deps);
  await updater.init();
  return { updater, downloader, repair: () => { Object.assign(deps, healthy); } };
}

const cases: Array<{ name: string; broken: Partial<RemoteDeps>; message: RegExp }> = [
  {
    name: 'the installer was deleted since the download',
    broken: { hash: async () => { throw Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' }); } },
    message: /ENOENT/,
  },
  {
    name: 'the package tool rejects',
    broken: { install: async () => { throw new Error('spawn failed'); } },
    message: /spawn failed/,
  },
  {
    name: 'the package tool throws synchronously',
    broken: { install: () => { throw new Error('spawn failed'); } },
    message: /spawn failed/,
  },
  {
    name: 'the installed package cannot be read',
    broken: { readVersion: () => { throw new Error('unreadable package'); } },
    message: /unreadable package/,
  },
];

for (const { name, broken, message } of cases) {
  test(`install: ${name}: failed, then cancel, download and install work again`, async () => {
    const { updater, downloader, repair } = await brokenHost(broken);
    updater.download();
    const answer = await updater.install({ version: VERSION, force: false });
    assert.equal(answer.phase, 'failed');
    assert.equal(answer.version, VERSION);
    assert.equal(answer.code, 'install_failed');
    assert.match(answer.message ?? '', message);
    assert.deepEqual(updater.state(), answer, 'the next poll reads the same failure');

    // A download straight from the failure, without a cancel first.
    assert.equal(updater.download().phase, 'ready');
    assert.equal(downloader.starts, 2);

    // The same failure again, this time dismissed with a cancel.
    assert.equal((await updater.install({ version: VERSION, force: false })).phase, 'failed');
    assert.equal((await updater.cancel()).phase, 'ready');
    assert.equal(updater.download().phase, 'ready');

    repair();
    assert.equal((await updater.install({ version: VERSION, force: false })).phase, 'applying');
  });
}
