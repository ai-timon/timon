'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { fetchCapabilities, isPageSurfaceAllowed } from '@/lib/capabilities';
import { t } from '@/lib/i18n';
import { activateIslandTab, closeIslandTab, openIslandTab, useIslandBus } from '@/lib/island-bus';
import { useSlotEntries } from '@/lib/plugin-host/render';
import { hasSettingsDrafts } from '@/lib/settings-drafts';
import { SETTINGS_ISLAND_TYPE, settingsIslandContent, settingsIslandTab } from '@/lib/settings-island';
import { isSettingsScroll, liveSettingsParam, SETTINGS_PARAM, useSettingsNavigation } from '@/lib/settings-navigation';
import { isSettingsShortcut } from '@/lib/settings-shortcut';
import { detectTerminalPlatform } from '@/lib/terminal-keys';
import { loadSettingsDialog } from './settings-dialog-load';

/**
 * The dialog and its ~20 panes are fetched the first time `?settings=` shows
 * up, not with the root layout every page loads (docs/BUNDLE-SIZE.md). The
 * dialog itself still decides what an unknown target or a viewer without the
 * surface gets: this gate only checks that a target is asked for at all.
 * The opening gesture has usually started the download already.
 */
const SettingsDialog = dynamic(
  () => loadSettingsDialog().then((m) => m.SettingsDialog),
  { ssr: false },
);

/** How long a page that just loaded may take to announce its workspace before it is taken to have none. */
const WORKSPACE_WAIT_MS = 1500;

/**
 * Where Settings shows when the address asks for it: a popup of the page's
 * island workspace, that docks, moves and folds like any other, or a dialog
 * where there is none to hold it (a phone, the first setup, a standalone
 * window). Once a dialog, it stays one until it closes.
 */
export function SettingsDialogHost(): ReactElement | null {
  const searchParams = useSearchParams();
  const asked = searchParams.get(SETTINGS_PARAM);
  const [dialog, setDialog] = useState(false);
  const bus = useIslandBus();
  const registered = useSlotEntries('island.content').some((entry) => `${entry.pluginId}:${entry.key ?? ''}` === SETTINGS_ISLAND_TYPE);
  const roomy = bus.present && !bus.narrow && registered;
  const waited = useWaited(usePathname());
  // Open already, it is shown where it is, were the window made narrow since.
  const tabId = bus.present && registered ? settingsIslandTab(bus.tabs)?.id ?? null : null;

  useEffect(() => {
    if (asked === null) { setDialog(false); return; }
    if (dialog) return;
    if (tabId) {
      // Following the reader's scroll is no reason to come in front of another popup.
      if (!isSettingsScroll(asked)) activateIslandTab(tabId);
    } else if (liveSettingsParam() === null) {
      // The island has just closed and cleaned the address: this render is the one before.
    } else if (roomy) {
      if (!openIslandTab(settingsIslandContent(asked), { edge: 'float' })) setDialog(true);
    } else if ((bus.present && bus.narrow) || waited) {
      setDialog(true);
    }
  }, [asked, dialog, tabId, roomy, waited, bus.present, bus.narrow]);

  useBackCloses(asked, tabId);
  useSettingsShortcut(dialog);
  return asked !== null && dialog ? <SettingsDialog /> : null;
}

/** True once the page has had the time to announce a workspace. Starts again on each page. */
function useWaited(pathname: string | null): boolean {
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setOver(pathname), WORKSPACE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pathname]);
  return over !== null && over === pathname;
}

/**
 * Opening Settings adds an entry to the history, so Back closes it. Only the
 * Back button: a link of the page that drops the parameter (another
 * conversation) leaves the island where it is.
 */
function useBackCloses(asked: string | null, tabId: string | null): void {
  const latest = useRef({ asked, tabId });
  latest.current = { asked, tabId };
  useEffect(() => {
    const onBack = () => {
      const { asked: before, tabId: open } = latest.current;
      if (before === null || open === null || liveSettingsParam() !== null) return;
      if (hasSettingsDrafts()) toast(t('settingsDialog.unsavedKept'));
      else closeIslandTab(open);
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);
}

/**
 * Ctrl+, / Cmd+, from any page, a text field included, as in other apps.
 * Capture phase: a menu's search field that stops its keys from bubbling
 * must not swallow an app-wide chord.
 * Pressed again over the open dialog it does nothing: the dialog stays on the
 * tab it shows; an open island comes forward. The capabilities are read at the
 * press, not at mount, so the sign-in page does not ask for them; a viewer
 * whose gear is hidden gets nothing from the keyboard either.
 */
function useSettingsShortcut(isOpen: boolean): void {
  const { open } = useSettingsNavigation();
  useEffect(() => {
    if (isOpen) return;
    const platform = detectTerminalPlatform();
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !isSettingsShortcut(e, platform)) return;
      e.preventDefault();
      void fetchCapabilities().then((caps) => {
        if (caps !== null && isPageSurfaceAllowed(caps, '/settings')) open();
      });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isOpen, open]);
}
