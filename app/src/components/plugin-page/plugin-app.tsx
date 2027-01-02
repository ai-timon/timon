'use client';

/**
 * The app a plugin's page offers to install, or the one the person already
 * has. Read once by the page, for every place that leads to it: the header's
 * menu, the overview, the settings. They all open the same dialog.
 */
import { useCallback, useState, type ReactElement } from 'react';
import { StandaloneInstallPanel } from '@/components/standalone-install/standalone-install-dialog';
import { StandaloneInstallSection, useStandaloneInstallView } from '@/components/standalone-install/standalone-install-section';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { StandaloneInstallView } from '@/lib/standalone-install';

export type PluginApp = {
  pluginId: string;
  /** `null` when the plugin offers no app and the person has none of it. */
  view: StandaloneInstallView | null;
  /** The person has the app: it can be managed and removed whatever became of the plugin. */
  installed: boolean;
  open: () => void;
  dialog: ReactElement | null;
};

/**
 * `active` is false for what can never be an app (a module of the product).
 * It never depends on the plugin running, nor on its being here: an app
 * outlives its plugin, and this page is where it is removed.
 */
export function usePluginApp({ pluginId, name, active, pluginHere }: {
  pluginId: string;
  name: string;
  active: boolean;
  /** The plugin itself is installed: removing the app says it stays. */
  pluginHere: boolean;
}): PluginApp {
  const { view, reload } = useStandaloneInstallView(pluginId, active);
  const [opened, setOpened] = useState(false);
  const [locked, setLocked] = useState(false);
  const open = useCallback(() => setOpened(true), []);
  // Read again: the dialog may have written or removed the launcher the rows speak of.
  const close = useCallback(() => { setOpened(false); reload(); }, [reload]);
  const shown = active && view && (view.eligible || view.app) ? view : null;
  const dialog = opened && shown ? (
    // Nothing closes it while it writes the app or its launcher.
    <Dialog open onOpenChange={(next) => { if (!next && !locked) close(); }}>
      <DialogContent className="flex max-h-[min(90vh,780px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <StandaloneInstallPanel
          view={shown}
          pluginLabel={name}
          pluginHere={pluginHere}
          onChanged={reload}
          onBack={close}
          onClose={close}
          onLockedChange={setLocked}
        />
      </DialogContent>
    </Dialog>
  ) : null;
  return { pluginId, view: shown, installed: Boolean(shown?.app), open, dialog };
}

/** The "App" row, drawn wherever the page shows it; nothing without an app. */
export function PluginAppSection({ app }: { app: PluginApp }): ReactElement | null {
  return app.view && <StandaloneInstallSection pluginId={app.pluginId} view={app.view} onOpen={app.open} />;
}

/** What the one gesture on the app is called, in the menu as on the row. */
export function pluginAppLabel(app: PluginApp): string {
  return app.installed ? 'pluginsPage.standalone.manage' : 'pluginsPage.standalone.installOpen';
}
