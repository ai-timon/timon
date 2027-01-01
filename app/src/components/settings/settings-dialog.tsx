'use client';

/**
 * The two places Settings shows in (`settings-dialog-host.tsx` picks one): an
 * island of the page's workspace, or a dialog over a page that has none. Both
 * hold the same panel; only what surrounds it differs.
 */
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { useSearchParams } from 'next/navigation';
import { confirmAction } from '@/components/confirm-dialog/confirm-dialog-context';
import { useIslandContent } from '@/components/islands/island-content';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { isPageSurfaceAllowed, useCapabilities } from '@/lib/capabilities';
import { t } from '@/lib/i18n';
import { registerSettingsIsland } from '@/lib/secondary-poll';
import { askDiscardSettingsDrafts, clearSettingsDrafts, useSettingsDrafts } from '@/lib/settings-drafts';
import { parseSettingsIslandParams } from '@/lib/settings-island';
import { parseSettingsParam } from '@/lib/settings-layout';
import { SETTINGS_PARAM, useSettingsNavigation } from '@/lib/settings-navigation';
import { SettingsCloseButton, SettingsDialogFrame } from './settings-dialog-frame';
import { SettingsPanel } from './settings-panel';

/** The workspace stores a tab with its parameters: not at every line the reader scrolls past. */
const REMEMBER_MS = 500;

export function SettingsDialog(): ReactElement | null {
  const target = parseSettingsParam(useSearchParams().get(SETTINGS_PARAM));
  const caps = useCapabilities();
  const { close } = useSettingsNavigation();
  const { drafts } = useSettingsDrafts();
  const unsavedRef = useRef(false);
  unsavedRef.current = Object.keys(drafts).length > 0;
  const escapeRef = useRef<(() => boolean) | null>(null);
  const leave = useCallback(async () => {
    if (!await askDiscardSettingsDrafts(() => confirmAction({
      title: t('confirmDialog.discardChanges'), confirmLabel: t('confirmDialog.discard'), destructive: true,
    }))) return;
    clearSettingsDrafts();
    close();
  }, [close]);
  const onClose = useCallback(() => { void leave(); }, [leave]);
  // Fail closed while caps load, and for a viewer without the surface.
  if (!target || caps === null || !isPageSurfaceAllowed(caps, '/settings')) return null;
  return (
    <SettingsDialogFrame onClose={onClose} unsavedRef={unsavedRef} escapeRef={escapeRef}>
      <div className="flex min-h-0 w-full flex-col bg-kit-chrome has-[[data-settings-panel=page]]:bg-kit-surface-0">
        {/* Below sm the frame goes fullscreen: this header then sits flush against
            the top edge, which in a standalone iOS PWA is the status bar / Dynamic
            Island, not a Safari chrome that would have pushed it down on its own. */}
        <header className="flex shrink-0 items-center gap-3 pb-1 pl-5 pr-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <DialogTitle className="min-w-0 flex-1 truncate text-kit-ui font-semibold text-kit-foreground">{t('settings.title')}</DialogTitle>
          {/* Radix wants a description; the visible one said nothing a user needed. */}
          <DialogDescription className="sr-only">{t('settings.description')}</DialogDescription>
          <SettingsCloseButton onClose={onClose} />
        </header>
        <SettingsPanel escapeRef={escapeRef} />
      </div>
    </SettingsDialogFrame>
  );
}

/** Content of `@timon/settings:settings` (`plugins-client/settings.tsx`). */
export function SettingsIsland(): ReactElement {
  const { params, setParams, active } = useIslandContent();
  const stored = typeof params.at === 'string' ? params.at : null;
  // Ahead of what the workspace stores, which waits for the reader to settle.
  const [at, setAt] = useState({ stored, here: stored });
  if (at.stored !== stored) setAt({ stored, here: stored });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const write = useRef(setParams);
  write.current = setParams;
  const onPlace = useCallback((param: string) => {
    setAt((now) => (now.here === param ? now : { ...now, here: param }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => write.current(parseSettingsIslandParams({ at: param })), REMEMBER_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => (active ? registerSettingsIsland() : undefined), [active]);
  // Fail closed, as the dialog does: a role can change while the island is open.
  const caps = useCapabilities();
  if (caps === null || !isPageSurfaceAllowed(caps, '/settings')) return <div className="h-full bg-kit-chrome" />;
  return <div className="flex h-full min-h-0 min-w-0"><SettingsPanel remembered={at.here} onPlace={onPlace} /></div>;
}
