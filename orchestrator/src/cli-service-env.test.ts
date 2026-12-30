import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

process.env.TIMON_HOME ??= mkdtempSync(join(tmpdir(), 'timon-home-'));

const { isLocalDaemonUrl, resolveApiUrl, updateApiUrl } = await import('../bin/cli-api.mjs');
const { installedServiceEnvironment, unnamedServiceEnvironment } = await import('../bin/cli-service-env.mjs');
const { applyEnvOverrides } = await import('./config/load.js');
const { TimonConfigSchema } = await import('./config/schema.js');
const { markPackagedCli } = await import('./host/service-environment.js');
const { packagedServiceOptions } = await import('./host/packaged-service.js');
const install = await import('./host/service-install.js');

const PLATFORMS = ['linux', 'darwin', 'win32'] as const;
type Platform = (typeof PLATFORMS)[number];

function fresh(): { home: string; userHome: string } {
  return {
    home: mkdtempSync(join(tmpdir(), 'timon-svc-home-')),
    userHome: mkdtempSync(join(tmpdir(), 'timon-svc-user-')),
  };
}

function put(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

/** Writes the definition `timon service install` would, with the real renderers. */
function installService(
  platform: Platform, at: { home: string; userHome: string }, ports: { daemon: number; app: number },
  kind: 'agent' | 'launch-daemon' = 'agent',
): void {
  const environment = { TIMON_DESKTOP_SERVICE: '1', TIMON_APP_ENABLED: '1', TIMON_APP_PORT: String(ports.app) };
  const opts = {
    platform, homeDir: at.userHome, timonHome: at.home, userName: 'sam', uid: 501, heapMb: 4096,
    installDir: join(at.userHome, 'resources', 'orchestrator'), nodePath: join(at.userHome, 'timon'),
    port: ports.daemon, environment, exec: () => ({ code: 0, stdout: '', stderr: '' }),
  };
  if (platform === 'linux') {
    const packaged = packagedServiceOptions(opts, opts.nodePath, ports.app);
    put(install.unitPath(at.userHome, packaged.unitName), packaged.unitContent!);
  } else if (platform === 'win32') {
    put(join(at.home, 'run', 'timon-service.json'), install.renderWindowsLauncherConfig(opts));
  } else if (kind === 'agent') {
    put(install.plistPath(at.userHome), install.renderPlist(opts));
  } else {
    put(install.macosLauncherPath(at.home), install.renderMacLauncher(opts));
  }
}

test('the CLI reads back the ports each service definition gives its daemon', () => {
  for (const [platform, kind] of [
    ['linux', 'agent'], ['darwin', 'agent'], ['darwin', 'launch-daemon'], ['win32', 'agent'],
  ] as const) {
    const at = fresh();
    assert.deepEqual(installedServiceEnvironment(at.home, { platform, userHome: at.userHome }), {}, platform);
    installService(platform, at, { daemon: 3020, app: 3120 }, kind);
    assert.deepEqual(
      installedServiceEnvironment(at.home, { platform, userHome: at.userHome }),
      { PORT: '3020', TIMON_APP_PORT: '3120', TIMON_APP_ENABLED: '1' },
      `${platform} ${kind}`,
    );
  }
});

test('a launchd agent of another data directory says nothing about this one', () => {
  const other = fresh();
  installService('darwin', other, { daemon: 3020, app: 3120 });
  const { home } = fresh();
  assert.deepEqual(installedServiceEnvironment(home, { platform: 'darwin', userHome: other.userHome }), {});
});

test('a config file without daemon.listen keeps the packaged service\'s port', () => {
  // A server installed from a terminal, then `timon plugin disable …`: the file
  // exists, names no port, and the service still listens where it was installed.
  for (const platform of PLATFORMS) {
    const at = fresh();
    const where = { packaged: true, platform, userHome: at.userHome };
    installService(platform, at, { daemon: 3010, app: 3110 });
    writeFileSync(join(at.home, 'timon.config.json'), JSON.stringify({ modules: { 'github-issues': false } }));
    assert.equal(resolveApiUrl(at.home, undefined, undefined, where), 'http://127.0.0.1:3010', platform);
    assert.equal(updateApiUrl(at.home, where), 'http://127.0.0.1:3010', platform);
    assert.equal(isLocalDaemonUrl(at.home, 'http://127.0.0.1:3010', where), true, platform);
    assert.equal(isLocalDaemonUrl(at.home, 'http://127.0.0.1:3000', where), false, platform);
    // A source checkout has no packaged service to read.
    assert.equal(resolveApiUrl(at.home, undefined, undefined, { platform, userHome: at.userHome }), 'http://localhost:3000');
  }
});

test('the port order: environment, then the file, then the service, then the bootstrap', () => {
  const at = fresh();
  const where = { packaged: true, platform: 'linux' as const, userHome: at.userHome };
  const url = () => resolveApiUrl(at.home, undefined, undefined, where);
  writeFileSync(join(at.home, 'desktop-bootstrap.json'), JSON.stringify({ daemonPort: 3030, appPort: 3130 }));
  installService('linux', at, { daemon: 3020, app: 3120 });
  assert.equal(url(), 'http://127.0.0.1:3020', 'the service beats the bootstrap');
  const write = (listen: unknown) => writeFileSync(join(at.home, 'timon.config.json'), JSON.stringify({ daemon: { listen } }));
  write({ host: '::1' });
  assert.equal(url(), 'http://[::1]:3020', 'a block naming only the host');
  write({ port: 3005 });
  assert.equal(url(), 'http://127.0.0.1:3005', 'the file beats the service');
  assert.equal(updateApiUrl(at.home, { ...where, port: '3040' }), 'http://127.0.0.1:3040');
  assert.equal(resolveApiUrl(at.home, 'https://env.example', undefined, where), 'https://env.example');
});

test('before reading its configuration, the CLI takes only the ports the file leaves out', () => {
  const at = fresh();
  const where = { platform: 'linux' as const, userHome: at.userHome };
  installService('linux', at, { daemon: 3010, app: 3110 });
  const file = join(at.home, 'timon.config.json');
  writeFileSync(file, JSON.stringify({ edition: 'expert' }));

  // What `timon update apply` and `timon service install` then hand the service.
  const electron = { ...process.versions, electron: '33.4.11' };
  const env: NodeJS.ProcessEnv = { ...unnamedServiceEnvironment(at.home, where) };
  markPackagedCli(env, electron, '0.1.3', at.home);
  const cfg = applyEnvOverrides(TimonConfigSchema.parse({ edition: 'expert' }), env);
  assert.equal(cfg.daemon.listen.port, 3010);
  assert.equal(cfg.app.listen.port, 3110);
  assert.equal(cfg.app.enabled, true);

  writeFileSync(file, JSON.stringify({ daemon: { listen: { port: 3005 } }, app: { enabled: false } }));
  assert.deepEqual(unnamedServiceEnvironment(at.home, where), { TIMON_APP_PORT: '3110' });
});
