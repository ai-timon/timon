import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { homeOfSystemdEnvironment, removeDesktopService } from './desktop-uninstall-service.js';
import { browserHostUnit } from './packaged-service.js';
import { launchDaemonPath, plistPath, unitPath, type ServiceOpts } from './service-install.js';

type Result = ReturnType<ServiceOpts['exec']>;
const ok = (stdout = ''): Result => ({ code: 0, stdout, stderr: '' });
const absent = (): Result => ({ code: 113, stdout: '', stderr: 'not found' });
function fixture(platform: NodeJS.Platform, execute: ServiceOpts['exec']) {
  const root = mkdtempSync(join(tmpdir(), 'timon-remove-service-test-'));
  const opts: ServiceOpts = { platform, homeDir: root, timonHome: join(root, '.timon'), installDir: join(root, 'app'),
    nodePath: process.execPath, uid: 502, userName: 'test', port: 3010, heapMb: 2048, exec: execute, pause: () => {},
    launchDaemonsDir: join(root, 'LaunchDaemons'), elevation: 'osascript' };
  const file = platform === 'darwin' ? plistPath(root) : unitPath(root);
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, 'test');
  mkdirSync(opts.timonHome); writeFileSync(join(opts.timonHome, 'valuable'), 'data');
  return { opts, file, clean: () => rmSync(root, { recursive: true, force: true }) };
}

test('macOS waits for launchd exit before removing its plist and preserves data', () => {
  let prints = 0; const calls: string[] = [];
  const f = fixture('darwin', (cmd, args) => {
    calls.push(`${cmd}:${args[0]}`);
    if (cmd.endsWith('plutil')) return ok(f.opts.timonHome);
    if (args[0] === 'print') return ++prints <= 3 ? ok(`\tTIMON_HOME => ${f.opts.timonHome}\n`) : absent();
    assert.equal(existsSync(f.file), true); return ok();
  });
  try {
    removeDesktopService(f.opts);
    assert.equal(prints, 4); assert.equal(existsSync(f.file), false);
    assert.equal(existsSync(join(f.opts.timonHome, 'valuable')), true);
    assert.equal(calls.includes('launchctl:bootout'), true);
  } finally { f.clean(); }
});

for (const failure of ['foreign', 'bootout', 'timeout', 'query']) test(`macOS ${failure} prevents plist deletion`, () => {
  const f = fixture('darwin', (cmd, args) => {
    if (cmd.endsWith('plutil')) return ok(failure === 'foreign' ? '/another/home' : f.opts.timonHome);
    if (args[0] === 'print') return failure === 'query' ? { code: 5, stdout: '', stderr: 'denied' } : ok(`TIMON_HOME => ${f.opts.timonHome}\n`);
    if (args[0] === 'bootout' && failure === 'bootout') return { code: 5, stdout: '', stderr: 'denied' };
    return ok();
  });
  try { assert.throws(() => removeDesktopService(f.opts)); assert.equal(existsSync(f.file), true); }
  finally { f.clean(); }
});

test('macOS: a LaunchDaemon is verified by its TIMON_HOME, then removed under one administrator prompt', () => {
  const calls: string[] = [];
  const f = fixture('darwin', (cmd, args) => {
    calls.push(`${cmd}:${args[0]}:${args[1] ?? ''}`);
    if (cmd.endsWith('plutil')) return ok(f.opts.timonHome);
    if (cmd === 'osascript') return ok('TIMON-STEP bootout=0\nTIMON-STEP wait=0\nTIMON-STEP remove=0\n');
    if (args[0] === 'print') return ok(`\tTIMON_HOME => ${f.opts.timonHome}\n`);
    if (args[0] === 'bootout') return absent();
    return ok();
  });
  try {
    rmSync(f.file);
    const daemon = launchDaemonPath(f.opts.launchDaemonsDir);
    mkdirSync(dirname(daemon), { recursive: true }); writeFileSync(daemon, 'test');
    removeDesktopService(f.opts);
    assert.ok(calls.includes('launchctl:print:system/com.timon.daemon'));
    assert.equal(calls.filter((c) => c.startsWith('osascript')).length, 1);
    assert.equal(existsSync(join(f.opts.timonHome, 'valuable')), true);
  } finally { f.clean(); }
});

test('macOS missing service is an idempotent success', () => {
  const f = fixture('darwin', () => absent());
  try { rmSync(f.file); removeDesktopService(f.opts); }
  finally { f.clean(); }
});

// The unit carries a Windows home on a Windows host, which the systemd reader
// cannot match: the Linux removal only runs on Linux.
const LINUX_UNIT = process.platform === 'win32' && 'a systemd unit is read with POSIX paths';
for (const failure of [null, 'foreign', 'stop', 'still-running', 'reload']) test(`Linux ${failure ?? 'success'} verifies the unit and shutdown`, { skip: LINUX_UNIT }, () => {
  const calls: string[] = [];
  const f = fixture('linux', (_cmd, args) => {
    calls.push(args.join(' '));
    if (args.includes('--property=LoadState,FragmentPath,Environment,NeedDaemonReload')) return ok(
      `LoadState=loaded\nFragmentPath=${f.file}\nEnvironment=TIMON_HOME=${failure === 'foreign' ? '/another/home' : f.opts.timonHome}\nNeedDaemonReload=no\n`);
    if (args.includes('disable') && failure === 'stop') return { code: 1, stdout: '', stderr: 'denied' };
    if (args.includes('--property=ActiveState,MainPID')) return ok(failure === 'still-running' ? 'ActiveState=active\nMainPID=123\n' : 'ActiveState=inactive\nMainPID=0\n');
    if (args.includes('daemon-reload') && failure === 'reload') return { code: 1, stdout: '', stderr: 'denied' };
    return ok();
  });
  writeFileSync(f.file, `Environment="TIMON_HOME=${f.opts.timonHome}"\n`);
  try {
    if (failure) assert.throws(() => removeDesktopService(f.opts)); else removeDesktopService(f.opts);
    assert.equal(existsSync(f.file), Boolean(failure && failure !== 'reload'));
    assert.equal(existsSync(join(f.opts.timonHome, 'valuable')), true);
    if (failure === 'foreign') assert.equal(calls.some(c => c.includes('disable')), false);
  } finally { f.clean(); }
});

for (const failure of [null, 'foreign', 'query', 'stop']) test(`Windows ${failure ?? 'success'} checks the owning home and reports errors`, () => {
  let queries = 0;
  const f = fixture('win32', (_cmd, _args) => {
    if (++queries === 1) {
      if (failure === 'query') return { code: 1, stdout: '', stderr: 'access denied' };
      return ok(JSON.stringify({ Arguments: `/c set TIMON_HOME=${failure === 'foreign' ? 'C:\\elsewhere' : f.opts.timonHome}&& run` }));
    }
    return failure === 'stop' ? { code: 1, stdout: '', stderr: 'access denied' } : ok();
  });
  try {
    if (failure) assert.throws(() => removeDesktopService(f.opts)); else removeDesktopService(f.opts);
    if (failure === 'foreign' || failure === 'query') assert.equal(queries, 1);
    assert.equal(existsSync(join(f.opts.timonHome, 'valuable')), true);
  } finally { f.clean(); }
});

test('Windows recognises the task of its home in every revision, and no other home', () => {
  const home = 'C:\\Users\\Sam\\.timon';
  const actions = [
    `"C:\\T\\resources\\orchestrator\\dist\\host\\windows-service-launcher.js" "${home}\\run\\timon-service.json"`,
    `--timon-service "${home}\\run\\timon-service.json"`,
    `/d /s /c ""${home}\\run\\timon-service.cmd""`,
    `/c set TIMON_HOME=${home}&& run`,
  ];
  for (const [index, args] of actions.entries()) {
    for (const timonHome of [home, 'c:\\users\\sam\\.TIMON', 'C:\\Users\\Other\\.timon']) {
      const calls: string[] = [];
      const f = fixture('win32', (_cmd, a) => {
        calls.push(a.at(-1) ?? '');
        return calls.length === 1 ? ok(JSON.stringify({ Arguments: args })) : ok();
      });
      try {
        const opts = { ...f.opts, timonHome };
        const own = timonHome.toLowerCase() === home.toLowerCase() && (index < 3 || timonHome === home);
        if (own) removeDesktopService(opts); else assert.throws(() => removeDesktopService(opts), /another data directory/);
        assert.equal(calls.some((c) => c.includes('Unregister-ScheduledTask')), own, `${args} for ${timonHome}`);
      } finally { f.clean(); }
    }
  }
});

// Pure string cases: they run on every system, unlike the removals skipped above.
for (const [name, environment, home] of [
  ['unquoted 2-byte UTF-8', String.raw`TIMON_HOME=/home/jos\xc3\xa9/.timon`, '/home/jos\u00e9/.timon'],
  ['quoted 2-byte UTF-8', String.raw`"TIMON_HOME=/home/jos\xc3\xa9/.timon"`, '/home/jos\u00e9/.timon'],
  ['uppercase hex digits', String.raw`TIMON_HOME=/home/jos\xC3\xA9/.timon`, '/home/jos\u00e9/.timon'],
  ['Cyrillic', String.raw`TIMON_HOME=/home/\xd1\x96\xd0\xb2/.timon`, '/home/\u0456\u0432/.timon'],
  ['3-byte UTF-8', String.raw`TIMON_HOME=/home/\xe6\x97\xa5/.timon`, '/home/\u65e5/.timon'],
  ['4-byte UTF-8', String.raw`"TIMON_HOME=/home/\xf0\x9f\x98\x80/.timon"`, '/home/\u{1f600}/.timon'],
  ['raw UTF-8 beside escaped bytes', 'TIMON_HOME=/home/\u00e9\\xc3\\xa9/.timon', '/home/\u00e9\u00e9/.timon'],
  ['separate escaped runs', String.raw`TIMON_HOME=/\xc3\xa9/a\xc3\xa9`, '/\u00e9/a\u00e9'],
  ['ASCII byte', String.raw`TIMON_HOME=/home/my\x20home`, '/home/my home'],
  ['quoted spaces', String.raw`"TIMON_HOME=/home/my jos\xc3\xa9/.timon"`, '/home/my jos\u00e9/.timon'],
  ['quoted backslash and quote', String.raw`"TIMON_HOME=/a\\b\"c"`, String.raw`/a\b"c`],
  ['unquoted backslash', String.raw`TIMON_HOME=/a\\b`, String.raw`/a\b`],
  ['escaped backslash before a literal xNN', String.raw`"TIMON_HOME=/a\\xc3\\xa9"`, String.raw`/a\xc3\xa9`],
  ['other escapes stay as printed', String.raw`"TIMON_HOME=/a\nb"`, String.raw`/a\nb`],
  ['among other variables', String.raw`"PATH=/my bin:/bin" TIMON_HOME=/jos\xc3\xa9 PORT=3010`, '/jos\u00e9'],
  ['another variable ending in TIMON_HOME', 'OLD_TIMON_HOME=/a', ''],
  ['no home', 'PORT=3010', ''],
] as const) test(`systemd Environment: ${name}`, () => {
  assert.equal(homeOfSystemdEnvironment(environment), home);
});

for (const foreign of [false, true]) test(`Linux: a home systemd prints with UTF-8 escapes is ${foreign ? 'refused when it is another one' : 'recognised'}`, () => {
  let printed = '';
  const f = fixture('linux', (_cmd, args) => {
    if (args.includes('--property=LoadState,FragmentPath,Environment,NeedDaemonReload')) return ok(
      `LoadState=loaded\nFragmentPath=${f.file}\nEnvironment="TIMON_HOME=${printed}"\nNeedDaemonReload=no\n`);
    return args.includes('--property=ActiveState,MainPID') ? ok('ActiveState=inactive\nMainPID=0\n') : ok();
  });
  const opts = { ...f.opts, timonHome: join(f.opts.homeDir, 'jos\u00e9') };
  // The backslashes of a Windows temporary folder are escaped too, so this runs there as well.
  const quoted = opts.timonHome.replaceAll('\\', '\\\\');
  printed = quoted.replace('\u00e9', foreign ? String.raw`\xc3\xa8` : String.raw`\xc3\xa9`);
  writeFileSync(f.file, `Environment="TIMON_HOME=${quoted}"\n`);
  try {
    if (foreign) assert.throws(() => removeDesktopService(opts), /another data directory/); else removeDesktopService(opts);
    assert.equal(existsSync(f.file), foreign);
  } finally { f.clean(); }
});

/**
 * The browser host was removed after the daemon, its failure swallowed: a host that would not
 * stop lost its file while still loaded (audit I10). It goes first now, and its failure stops
 * the removal before the daemon is touched.
 */
for (const hostStops of [true, false]) test(`Linux: the browser host ${hostStops ? 'stops and goes first' : 'that will not stop keeps everything in place'}`, { skip: LINUX_UNIT }, () => {
  const calls: string[] = [];
  const f = fixture('linux', (_cmd, args) => {
    calls.push(args.join(' '));
    if (args.includes('--property=LoadState,FragmentPath,Environment,NeedDaemonReload')) return ok(
      `LoadState=loaded\nFragmentPath=${f.file}\nEnvironment=TIMON_HOME=${f.opts.timonHome}\nNeedDaemonReload=no\n`);
    const host = args.some((a) => a.startsWith('timon-browser-'));
    if (args.includes('disable') && host && !hostStops) return { code: 1, stdout: '', stderr: 'denied' };
    if (args.includes('--property=ActiveState,MainPID')) return ok(host && !hostStops ? 'ActiveState=active\nMainPID=77\n' : 'ActiveState=inactive\nMainPID=0\n');
    return ok();
  });
  writeFileSync(f.file, `Environment="TIMON_HOME=${f.opts.timonHome}"\n`);
  const unit = browserHostUnit(f.opts.timonHome);
  const hostFile = unitPath(f.opts.homeDir, unit);
  writeFileSync(hostFile, 'host');
  try {
    if (hostStops) removeDesktopService(f.opts);
    else assert.throws(() => removeDesktopService(f.opts), new RegExp(`${unit} did not stop.*systemctl --user disable --now ${unit}`));
    assert.equal(existsSync(hostFile), !hostStops);
    assert.equal(existsSync(f.file), !hostStops, 'the daemon follows the host');
    const daemonStop = calls.indexOf('--user disable --now timon-orchestrator');
    if (hostStops) assert.ok(calls.indexOf(`--user disable --now ${unit}`) < daemonStop, JSON.stringify(calls));
    else assert.equal(daemonStop, -1, JSON.stringify(calls));
    assert.equal(existsSync(join(f.opts.timonHome, 'valuable')), true);
  } finally { f.clean(); }
});

test('Linux: a host left behind by an interrupted removal is removed once the daemon is gone', { skip: LINUX_UNIT }, () => {
  const f = fixture('linux', (_cmd, args) => (args.includes('--property=ActiveState,MainPID')
    ? ok('ActiveState=inactive\nMainPID=0\n')
    : args.includes('show') ? { code: 4, stdout: 'LoadState=not-found\n', stderr: '' } : ok()));
  const hostFile = unitPath(f.opts.homeDir, browserHostUnit(f.opts.timonHome));
  try {
    rmSync(f.file); writeFileSync(hostFile, 'host');
    removeDesktopService(f.opts);
    assert.equal(existsSync(hostFile), false);
  } finally { f.clean(); }
});

test('Linux missing service accepts systemctl exit 4 without modifying anything', () => {
  let calls = 0;
  const f = fixture('linux', () => { calls++; return { code: 4, stdout: 'LoadState=not-found\n', stderr: '' }; });
  try { rmSync(f.file); removeDesktopService(f.opts); assert.equal(calls, 1); }
  finally { f.clean(); }
});

test('TIM-0115: Windows desktop removal also sweeps the daemon of this installation, and does not fail when it cannot', () => {
  const calls: string[] = [];
  const f = fixture('win32', (_cmd, args) => {
    const script = args.at(-1) ?? '';
    calls.push(script);
    if (calls.length === 1) return ok(JSON.stringify({ Arguments: `/c set TIMON_HOME=${f.opts.timonHome}&& run` }));
    // The sweep is best effort: a daemon out of reach is reported by the exit code, never thrown.
    return script.includes('terminal-host') ? { code: 5, stdout: '', stderr: '' } : ok();
  });
  try {
    removeDesktopService(f.opts);
    const sweep = calls.at(-1)!;
    assert.match(sweep, /taskkill\.exe \/F \/T/);
    assert.match(sweep, /dist.boot\.js/);
    assert.match(sweep, /terminal-host/);
  } finally { f.clean(); }
});
