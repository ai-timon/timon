'use client';

/**
 * Settings shows over whatever page is on screen, in an island of its
 * workspace or as a dialog (`settings-dialog-host.tsx`), and is addressed by
 * the `?settings=<category>[/<tab>]` query parameter. The page underneath keeps
 * its own parameters (a chat's `?mission=`…), which is why every move starts
 * from the live URL instead of rebuilding one from the pathname.
 */
import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { formatSettingsParam, type SettingsAccountView, type SettingsTarget } from './settings-layout';
import { ADD_PROVIDER_PARAM, PROVIDER_PARAM, type AddProviderChoice } from './providers';
import { revealSettingsIsland } from './settings-island';
import { loadSettingsDialog } from '@/components/settings/settings-dialog-load';

export const SETTINGS_PARAM = 'settings';

/** The tab that lists the providers and opens the page of one (`provider=<id>`). */
export const PROVIDERS_TARGET: SettingsTarget = { category: 'models', tab: 'backends' };

const DEFAULT_TARGET: SettingsTarget = { category: 'interface', tab: null };

/** What the address of Settings is made of. */
const ADDRESS_PARAMS = [SETTINGS_PARAM, PROVIDER_PARAM, ADD_PROVIDER_PARAM] as const;

function currentUrl(): URL {
  return new URL(window.location.href);
}

function relative(url: URL): string {
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Where the live address says Settings stands: `useSearchParams` can be one render late. */
export function liveSettingsParam(): string | null {
  return typeof window === 'undefined' ? null : currentUrl().searchParams.get(SETTINGS_PARAM);
}

/**
 * Href of the page on screen with Settings opened on `target`. The page of
 * one provider belongs to the providers tab: any move of Settings leaves it.
 */
export function settingsHref(target: SettingsTarget = DEFAULT_TARGET): string {
  const url = currentUrl();
  url.searchParams.set(SETTINGS_PARAM, formatSettingsParam(target));
  url.searchParams.delete(PROVIDER_PARAM);
  url.searchParams.delete(ADD_PROVIDER_PARAM);
  return relative(url);
}

/** Href of the page of one provider, over the page on screen (`docs/PLUGINS.md`, `settings.provider.section`). */
export function providerPageHref(id: string): string {
  const url = currentUrl();
  url.searchParams.set(SETTINGS_PARAM, formatSettingsParam(PROVIDERS_TARGET));
  url.searchParams.set(PROVIDER_PARAM, id);
  url.searchParams.delete(ADD_PROVIDER_PARAM);
  return relative(url);
}

/** Href of the "Add a provider" page, on the way chosen or before a choice. */
export function addProviderHref(choice: AddProviderChoice | null): string {
  const url = currentUrl();
  url.searchParams.set(SETTINGS_PARAM, formatSettingsParam(PROVIDERS_TARGET));
  url.searchParams.delete(PROVIDER_PARAM);
  url.searchParams.set(ADD_PROVIDER_PARAM, choice ?? '');
  return relative(url);
}

/** The providers list again, Settings left where it is. */
export function providersListHref(): string {
  const url = currentUrl();
  url.searchParams.delete(PROVIDER_PARAM);
  url.searchParams.delete(ADD_PROVIDER_PARAM);
  return relative(url);
}

function withoutSettings(): string {
  const url = currentUrl();
  for (const key of ADDRESS_PARAMS) url.searchParams.delete(key);
  return relative(url);
}

/**
 * The page's own address again, once the Settings island closed. At once and
 * without a navigation: the host would otherwise read an address that still
 * asks for Settings, and open it again.
 */
export function forgetSettingsAddress(): void {
  if (typeof window === 'undefined') return;
  if (ADDRESS_PARAMS.some((key) => currentUrl().searchParams.has(key))) window.history.replaceState(null, '', withoutSettings());
}

/** Written by the reader scrolling through a page, not by a move: it must not bring the island forward. */
let scrolled: string | null = null;

/** The address follows the part being read. No navigation, no history entry. */
export function followSettingsScroll(target: SettingsTarget): string {
  const param = formatSettingsParam(target);
  if (liveSettingsParam() !== param) {
    scrolled = param;
    window.history.replaceState(null, '', settingsHref(target));
  }
  return param;
}

export function isSettingsScroll(param: string): boolean {
  return scrolled === param;
}

/** A move that was asked for: the same address is no longer the reader's scroll. */
function moved(): void {
  scrolled = null;
}

/**
 * Opens Settings on `target` from where no router is at hand (a toast, a
 * surface rendered outside the app router): Next keeps `useSearchParams` in
 * step with `history.pushState`, unless it is handed the router's own state
 * back, which it takes for a write of its own.
 */
export function openSettingsFromAnywhere(target: SettingsTarget = DEFAULT_TARGET): void {
  if (typeof window === 'undefined') return;
  moved();
  void loadSettingsDialog().catch(() => undefined);
  window.history.pushState(null, '', settingsHref(target));
  revealSettingsIsland();
}

/**
 * Reads where Settings stands now (tab, provider page, "Add a provider")
 * and returns what opens it there again later, over whatever page is on
 * screen by then. For a dialog that steps aside and offers a way back.
 */
export function captureSettingsReturn(): () => void {
  const now = currentUrl().searchParams;
  const kept = ADDRESS_PARAMS.flatMap((key) => {
    const value = now.get(key);
    return value === null ? [] : [[key, value] as const];
  });
  return () => {
    if (typeof window === 'undefined' || kept.length === 0) return;
    const url = currentUrl();
    for (const [key, value] of kept) url.searchParams.set(key, value);
    window.history.pushState(null, '', relative(url));
  };
}

export function useSettingsNavigation(): {
  open: (target?: SettingsTarget) => void;
  select: (target: SettingsTarget) => void;
  selectAccount: (view: SettingsAccountView) => void;
  close: () => void;
} {
  const router = useRouter();
  // Opening pushes, so Back closes Settings; switching tabs replaces, so
  // Back does not replay every tab visited.
  const open = useCallback((target?: SettingsTarget) => {
    // Already open in an island: the gear brings it forward on the page it
    // shows, a link moves it too.
    if (revealSettingsIsland() && !target) return;
    moved();
    // The panel's code downloads beside the navigation, not after it. Every
    // caller opens on an allowed gesture (the gear, or the shortcut once the
    // capabilities said yes); a failure is retried by the host.
    void loadSettingsDialog().catch(() => undefined);
    router.push(settingsHref(target), { scroll: false });
  }, [router]);
  const select = useCallback((target: SettingsTarget) => {
    moved();
    router.replace(settingsHref(target), { scroll: false });
  }, [router]);
  const selectAccount = useCallback((view: SettingsAccountView) => {
    const url = currentUrl();
    url.searchParams.set(SETTINGS_PARAM, view);
    url.searchParams.delete(PROVIDER_PARAM);
    url.searchParams.delete(ADD_PROVIDER_PARAM);
    router.replace(relative(url), { scroll: false });
  }, [router]);
  const close = useCallback(() => {
    router.replace(withoutSettings(), { scroll: false });
  }, [router]);
  return { open, select, selectAccount, close };
}

/**
 * List ↔ page of one provider, and list ↔ "Add a provider". Opening pushes,
 * so Back returns to the list; the way back of the page replaces, like a tab
 * switch, and so do `show`, which only rewrites the address of the page on
 * screen, and `choose`, which switches the way of adding.
 */
export function useProviderNavigation(): {
  open: (id: string) => void;
  show: (id: string) => void;
  back: () => void;
  add: () => void;
  choose: (choice: AddProviderChoice | null) => void;
} {
  const router = useRouter();
  const open = useCallback((id: string) => {
    router.push(providerPageHref(id), { scroll: false });
  }, [router]);
  const show = useCallback((id: string) => {
    router.replace(providerPageHref(id), { scroll: false });
  }, [router]);
  const back = useCallback(() => {
    router.replace(providersListHref(), { scroll: false });
  }, [router]);
  const add = useCallback(() => {
    router.push(addProviderHref(null), { scroll: false });
  }, [router]);
  const choose = useCallback((choice: AddProviderChoice | null) => {
    router.replace(addProviderHref(choice), { scroll: false });
  }, [router]);
  return { open, show, back, add, choose };
}
