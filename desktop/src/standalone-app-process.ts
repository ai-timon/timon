/**
 * What the process of a standalone app does once it has its handoff: its
 * window and everything around it. Moved out of `mac-app-process.ts`.
 */
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, dialog, Menu, session, shell, systemPreferences } from 'electron';
import { rasterizeInHiddenWindow } from './app-install-electron.js';
import { WINDOW_BACKGROUND, windowScheme } from './appearance.js';
import { contextMenuTemplate } from './context-menu.js';
import { lockHolder } from './mac-app-bundle.js';
import {
  MAC_APP_HANDOFF_MAX_BYTES, isQuitHandoff, parseMacAppHandoff, routeArg, type MacAppOpenHandoff,
} from './mac-app-handoff.js';
import type { MacAppIdentity } from './mac-app-process.js';
import { reloadShortcut } from './reload-shortcuts.js';
import { parseMailtoLink } from './standalone-link.js';
import { StandaloneWindows } from './standalone-windows.js';
import { probeUi, StartupView } from './startup-view.js';
import { readUiZoom, stepUiZoom, writeUiZoom, zoomShortcut, type UiZoomFactor } from './ui-zoom.js';
import { LEAVE as UNLOAD_LEAVE, unloadPrompt } from './unload-prompt.js';
import { windowFrameless } from './window-frame.js';
import { LOCAL_MACHINE_ID, withMachineHeader } from './window-machine.js';
import { installWindowPermissions, microphoneAccess } from './window-permissions.js';

/** Timon's own data folder for its shell (`main.ts`): the apps' folders live under it. */
export function shellUserData(home: string): string {
  return join(home, 'desktop-profile');
}

const STDIN_WAIT_MS = 3_000;
const PENDING_MAIL_FILE = 'pending-mailto.json';
const PENDING_MAIL_MAX_AGE_MS = 2 * 60_000;
const SESSION_COOKIE = 'timon_session';

/** Stdin's text, read to its end or for `STDIN_WAIT_MS` at most; '' for a terminal or `/dev/null`. */
export function readStdin(): Promise<string> {
  return new Promise((done) => {
    if (process.stdin.isTTY) { done(''); return; }
    const chunks: Buffer[] = [];
    let size = 0;
    const finish = (): void => {
      clearTimeout(timer);
      process.stdin.removeAllListeners('data');
      process.stdin.pause();
      done(size > MAC_APP_HANDOFF_MAX_BYTES ? '' : Buffer.concat(chunks).toString('utf8'));
    };
    const timer = setTimeout(finish, STDIN_WAIT_MS);
    process.stdin.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAC_APP_HANDOFF_MAX_BYTES) chunks.push(chunk);
    });
    process.stdin.once('end', finish);
    process.stdin.once('error', finish);
  });
}

export function savePendingMail(profile: string, mailto: string): void {
  try {
    writeFileSync(join(profile, PENDING_MAIL_FILE), JSON.stringify({ mailto, at: Date.now() }), { mode: 0o600 });
  } catch { /* the message opens without its link */ }
}

/** The email link an earlier start of this app left for this one, once. */
export function takePendingMail(profile: string): string | null {
  const path = join(profile, PENDING_MAIL_FILE);
  if (!existsSync(path)) return null;
  try {
    const { mailto, at } = JSON.parse(readFileSync(path, 'utf8')) as { mailto?: unknown; at?: unknown };
    if (typeof at !== 'number' || Date.now() - at > PENDING_MAIL_MAX_AGE_MS) return null;
    return parseMailtoLink(mailto);
  } catch {
    return null;
  } finally {
    rmSync(path, { force: true });
  }
}

/** The app's window and everything around it, once Electron is ready. */
export function openApp(identity: MacAppIdentity, home: string, profile: string, first: MacAppOpenHandoff, log: (line: string) => void): StandaloneWindows {
  const { id } = identity;
  let handoff = first;
  let zoom: UiZoomFactor = readUiZoom(home);
  const origin = handoff.origin;
  const appSession = session.defaultSession;

  const applyCookies = async (from: MacAppOpenHandoff): Promise<void> => {
    for (const cookie of from.cookies) {
      // No expiry: a cookie of this run only, never written to the disk.
      await appSession.cookies.set({ url: origin, ...cookie }).catch((error: unknown) => {
        log(`[app] the cookie ${cookie.name} was not taken (${error instanceof Error ? error.message : String(error)})`);
      });
    }
  };
  void applyCookies(handoff);

  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
  appSession.webRequest.onBeforeSendHeaders((details, callback) => {
    callback({ requestHeaders: withMachineHeader(details, (contentsId) => windows.pinnedFor(contentsId)) });
  });

  const setZoom = (factor: UiZoomFactor): number => {
    zoom = factor;
    writeUiZoom(home, factor);
    windows.applyZoom(factor);
    return factor;
  };

  /** "Open Timon" and a page of Timon reached from the app: Timon's own window, at that route. */
  const openInTimon = (route: string): boolean => {
    const arg = routeArg(route);
    const { app: timonApp, executable } = handoff.timon;
    if (!arg || !executable.startsWith(`${timonApp}${sep}`)) return false;
    if (lockHolder(shellUserData(home)) !== null) {
      // Timon runs: a second start of it hands the route over and leaves.
      spawn(executable, [arg], { detached: true, stdio: 'ignore' }).on('error', () => undefined).unref();
    } else {
      // portability: macOS only, as above
      execFile('/usr/bin/open', ['-a', timonApp, '--args', arg], { timeout: 15_000 }, () => undefined);
    }
    return true;
  };

  const frameless = windowFrameless(process.env);
  const windows = new StandaloneWindows({
    home: profile,
    preload: fileURLToPath(new URL('./standalone-preload.cjs', import.meta.url)),
    frameless,
    origin: () => origin,
    daemonUp: () => true,
    zoom: () => zoom,
    setZoom,
    stepZoom: (direction) => setZoom(stepUiZoom(zoom, direction)),
    background: (scheme) => WINDOW_BACKGROUND[scheme ?? windowScheme(home, LOCAL_MACHINE_ID)],
    startup: (contents, url) => new StartupView(contents, url, {
      locale: () => handoff.locale,
      scheme: () => windowScheme(home, LOCAL_MACHINE_ID),
      frameless,
      probe: probeUi,
      sleep: (ms) => new Promise((done) => { setTimeout(done, ms); }),
      now: Date.now,
      onGiveUp: () => log('[standalone] the interface did not answer: the app window says so'),
      onLoaded: (loaded) => log(`[standalone] app window loaded: ${new URL(loaded).pathname}`),
    }),
    launchCommand: { file: process.execPath, args: [] },
    windowsIcon: () => null,
    rasterize: rasterizeInHiddenWindow,
    openInTimon,
    openExternal: (url) => { void shell.openExternal(url); },
    locale: () => handoff.locale,
    contextMenu: (params, contents) => contextMenuTemplate(params, contents, handoff.locale),
    onKey: (input, contents) => {
      const direction = zoomShortcut(input, process.platform);
      if (direction) { setZoom(stepUiZoom(zoom, direction)); return true; }
      const reload = reloadShortcut(input, process.platform);
      if (!reload) return false;
      if (reload === 'force') contents.reloadIgnoringCache();
      else contents.reload();
      return true;
    },
    onWheelZoom: (direction) => { setZoom(stepUiZoom(zoom, direction)); },
    confirmLeave: (w) => dialog.showMessageBoxSync(w, unloadPrompt(handoff.locale, identity.name)) === UNLOAD_LEAVE,
    log,
    allClosed: () => app.quit(),
    // The bundle lists `mailto:` in its Info.plist: the app itself becomes the email app.
    mailto: {
      claim: () => app.setAsDefaultProtocolClient('mailto'),
      release: () => app.removeAsDefaultProtocolClient('mailto'),
      held: () => app.isDefaultProtocolClient('mailto'),
    },
  });
  windows.installIpc();
  installWindowPermissions(appSession, {
    windowOrigin: () => origin,
    // Every page of this process is the app's: Timon's own rules never apply here.
    isWindow: () => false,
    microphone: microphoneAccess(process.platform, systemPreferences),
    log,
    appWindow: (contents, permission, isMainFrame, requesting) => windows.webPermission(contents, permission, isMainFrame, requesting),
  });

  app.on('second-instance', (_event, _argv, _cwd, data: unknown) => {
    const next = parseMacAppHandoff(data);
    if (next && isQuitHandoff(next)) { log('[app] asked to quit'); app.quit(); return; }
    if (next && next.origin === origin) {
      handoff = next;
      void applyCookies(next);
    }
    void windows.open(id, next?.mailto ? { mailto: next.mailto } : {});
  });
  // A click on the Dock tile with the window closed or hidden.
  app.on('activate', () => { void windows.open(id); });
  // The session leaves with the process, whatever the server set since.
  let cleared = false;
  app.on('will-quit', (event) => {
    if (cleared) return;
    event.preventDefault();
    cleared = true;
    void appSession.cookies.remove(origin, SESSION_COOKIE).catch(() => undefined)
      .then(() => appSession.cookies.flushStore())
      .catch(() => undefined)
      .finally(() => app.quit());
  });
  return windows;
}
