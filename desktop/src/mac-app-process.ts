/**
 * The process of a standalone app's macOS bundle (`mac-app-bundle.ts`): the
 * same code as Timon, started from the app's bundle, recognised by the
 * `TimonAppId` key of that bundle's `Info.plist` before anything else runs.
 *
 * It opens the app's window and nothing of Timon: no daemon, no tray, no
 * links of its own. Its data folder is its own (`app-profiles/<id>` under
 * Timon's), and with it its single-instance lock: Timon and the daemon never
 * see it. The person's session comes from Timon, on stdin (`mac-app-handoff.ts`);
 * the keychain is never touched (`use-mock-keychain`: the cookies it would
 * encrypt live in memory only).
 *
 * Started by the Dock or the Finder, the process has no handoff: it asks
 * Timon to start the app (Timon rebuilds the bundle first when it is stale)
 * and quits. An email link it was opened with waits in its data folder.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { app } from 'electron';
import { standaloneAppLink } from './app-install-format.js';
import { resolveTimonHome } from './config.js';
import { installDesktopLog } from './desktop-log.js';
import { bundleOfExecutable, macAppIdentity, macAppProfileDir } from './mac-app-bundle.js';
import { parseMacAppHandoff, isQuitHandoff } from './mac-app-handoff.js';
import { parseMailtoLink } from './standalone-link.js';
import {
  openApp, readStdin, savePendingMail, shellUserData, takePendingMail,
} from './standalone-app-process.js';
import type { StandaloneWindows } from './standalone-windows.js';

export type MacAppIdentity = NonNullable<ReturnType<typeof macAppIdentity>>;

/** This process's app when it was started from an app's bundle, or `null` (Timon itself). */
export function macAppOfThisProcess(): MacAppIdentity | null {
  if (process.platform !== 'darwin') return null;
  try {
    return macAppIdentity(readFileSync(join(bundleOfExecutable(process.execPath), 'Contents', 'Info.plist'), 'utf8'));
  } catch {
    return null;
  }
}

/** How long after `ready` an email link LaunchServices opened the app with may still arrive. */
const LINK_WAIT_MS = 500;

/** Asks Timon to start this app: Timon makes the handoff (and rebuilds a stale bundle first). */
function askTimon(identity: MacAppIdentity, log: (line: string) => void): void {
  const link = standaloneAppLink(identity.id, { window: true });
  const hostApp = identity.hostApp && existsSync(identity.hostApp) ? identity.hostApp : null;
  const args = hostApp ? ['-a', hostApp, link] : ['-b', identity.hostBundleId ?? 'com.timon.desktop', link];
  // portability: macOS only, this process exists only in a macOS bundle
  execFile('/usr/bin/open', args, { timeout: 15_000 }, (error) => {
    if (error) log(`[app ${identity.id}] Timon could not be asked to start the app (${error.message})`);
  });
}

/** Runs the app's process; called by `main.ts` instead of Timon's shell. */
export function runMacAppProcess(identity: MacAppIdentity): void {
  const requested = identity.home ?? resolveTimonHome();
  const home = existsSync(requested) ? realpathSync(requested) : resolve(resolveTimonHome());
  installDesktopLog(home);
  const { id } = identity;
  const log = (line: string): void => console.log(line.startsWith('[') ? line.replace(/^\[([^\]]+)\]/, `[$1 ${id}]`) : `[app ${id}] ${line}`);
  const profile = macAppProfileDir(shellUserData(home), id);
  mkdirSync(profile, { recursive: true, mode: 0o700 });
  // Before `ready`: the lock, the session, the name of the menu and of the About panel.
  app.setName(identity.name);
  app.setPath('userData', profile);
  app.commandLine.appendSwitch('use-mock-keychain');
  log(`[app] ${identity.name} starting (Timon ${app.getVersion()}), home ${home}`);

  let standalone: StandaloneWindows | null = null;
  let waitingMail: string | null = null;
  app.on('open-url', (event, url) => {
    event.preventDefault();
    const mailto = parseMailtoLink(url);
    if (!mailto) return;
    if (standalone) void standalone.open(id, { mailto });
    else waitingMail = mailto;
  });

  void readStdin().then(async (text) => {
    const handoff = parseMacAppHandoff(text);
    if (!handoff) {
      await app.whenReady();
      await new Promise((done) => { setTimeout(done, LINK_WAIT_MS); });
      if (waitingMail) savePendingMail(profile, waitingMail);
      log('[app] started without Timon: asking Timon to start it');
      askTimon(identity, log);
      app.quit();
      return;
    }
    // A running app receives what this start was given; this one leaves.
    if (!app.requestSingleInstanceLock(handoff) || isQuitHandoff(handoff)) {
      app.quit();
      return;
    }
    await app.whenReady();
    standalone = openApp(identity, home, profile, handoff, log);
    const mailto = handoff.mailto ?? takePendingMail(profile) ?? waitingMail ?? undefined;
    await standalone.open(id, mailto ? { mailto } : {});
  }).catch((error: unknown) => {
    log(`[app] failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    app.exit(1);
  });
}
