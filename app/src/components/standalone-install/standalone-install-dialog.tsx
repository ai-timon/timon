'use client';

/**
 * "Install as app" (docs/PLUGINS.md, "Standalone apps"): the dialog a
 * plugin's sheet opens for a `page` plugin that offers an app. The person
 * names the app, picks its logo (the plugin's, three drawn by an agent, a file
 * of theirs, or the initial badge), sees it at 16, 32 and 128 px on a light
 * and a dark surface, then installs it with one button.
 *
 * The record lives on the daemon (`/api/standalone-apps`); the launchers on
 * this computer are the desktop's (`window.timonDesktop.standaloneApps`),
 * named by the app's id only. One gesture does both: "Install" records the
 * app, then writes its launcher here. In a browser there is no launcher to
 * write: the same button records the app, and the status line says the
 * launcher comes from the desktop app.
 *
 * The main button and the line saying where the app stands on this computer
 * sit outside the scrolling area: nothing needed is ever below the fold.
 */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Check, ImagePlus, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ProviderSection } from '@/components/provider-page/provider-section';
import type { StandaloneLauncherState } from '@/lib/desktop';
import { apiErrorMessage } from '@/lib/api-error';
import { t } from '@/lib/i18n';
import { standaloneWindowRoute } from '@/lib/standalone-app';
import {
  LOGO_DRAFT_DESCRIPTION_MAX, LOGO_DRAFT_STYLES, STANDALONE_APP_NAME_MAX, badgeLogo, installOutcomeProblem, launcherLine,
  logoChoiceBody, logoChoiceImage, readLogoDrafts, readLogoFile, standaloneApi, standaloneDesktop, standaloneNameProblem,
  standalonePrimary, type LauncherLine, type LogoChoice, type LogoDraftStyle, type StandaloneInstallView,
} from '@/lib/standalone-install';
import { cn } from '@/lib/utils';

type Busy = 'install' | 'update' | 'repair' | 'uninstall' | 'open' | 'drafts' | null;

/** Where an install left the app: a launcher here, none this system takes, or none from a browser. */
type Placed = 'installed' | 'unsupported' | 'browser';

/** The end of an install: the app's name and icon as installed, and where it stands. */
type Done = { id: string; name: string; icon: string; placed: Placed };

/** Whether the "Current logo" option is offered: the app wears a logo that is not the plugin's own. */
function currentLogoShown(view: StandaloneInstallView): boolean {
  return view.app !== null && view.app.logo !== null && view.app.logo !== view.eligible?.icon;
}

/** The option checked for what the daemon holds; always one the dialog shows. */
export function initialChoice(view: StandaloneInstallView): LogoChoice {
  // `logo: null` on an app is the plugin's icon, read again by the daemon.
  if (view.app) return currentLogoShown(view) ? { kind: 'current' } : { kind: 'plugin' };
  return view.eligible?.icon ? { kind: 'plugin' } : { kind: 'badge' };
}

/**
 * The seed of the initial badge's colour: the plugin's id, known before the
 * app exists and the same after (one app per plugin and account), so the
 * badge previewed is the badge stored.
 */
export function badgeSeed(view: Pick<StandaloneInstallView, 'eligible' | 'app'>): string {
  return view.eligible?.pluginId ?? view.app?.pluginId ?? '';
}

/** The app's icon, square, at `size` px: the image, or the badge when there is none. */
export function AppIconImage({ src, size, className }: { src: string; size: number; className?: string }): ReactElement {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a checked data: URL, drawn as is
    <img src={src} alt="" width={size} height={size} draggable={false} className={cn('shrink-0 object-contain', className)} style={{ width: size, height: size }} />
  );
}

export function StandaloneInstallDialog({ open, onOpenChange, view, onChanged }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: StandaloneInstallView;
  /** The record changed: the caller reads the list again. */
  onChanged: () => void;
}): ReactElement | null {
  const desktop = useMemo(() => (open ? standaloneDesktop() : null), [open]);
  const { eligible, app, takenNames } = view;
  const [name, setName] = useState('');
  const [choice, setChoice] = useState<LogoChoice>({ kind: 'badge' });
  const [drafts, setDrafts] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [style, setStyle] = useState<LogoDraftStyle | null>(null);
  const [upload, setUpload] = useState<{ dataUrl: string; fileName: string } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [launcher, setLauncher] = useState<StandaloneLauncherState | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmUninstall, setConfirmUninstall] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  // A fresh form each time the dialog opens, on what the daemon holds now.
  useEffect(() => {
    if (!open) return;
    setName(view.app?.name ?? view.eligible?.defaultName ?? '');
    setChoice(initialChoice(view));
    setDrafts([]);
    setUpload(null);
    setUploadError(null);
    setError(null);
    setConfirmUninstall(false);
    setDone(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open only, not on every list refresh
  }, [open]);

  // After a save, the logo options follow the record read again: the option
  // checked is one the dialog shows ("Current logo" is hidden while the app
  // wears the plugin's icon), and nothing is left to update.
  const resync = useRef(false);
  useEffect(() => {
    if (!open || !resync.current) return;
    resync.current = false;
    setChoice(initialChoice(view));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the record's identity and logo are what a save changes
  }, [open, view.app?.id, view.app?.name, view.app?.logo, view.eligible?.icon]);

  const appId = app?.id ?? null;
  useEffect(() => {
    if (!open || !desktop || !appId) { setLauncher(null); return; }
    let live = true;
    void desktop.state(appId).then((state) => { if (live) setLauncher(state); }).catch(() => { if (live) setLauncher(null); });
    return () => { live = false; };
  }, [open, desktop, appId]);

  if (!eligible && !app) return null;
  const pluginId = eligible?.pluginId ?? app!.pluginId;
  const seed = badgeSeed(view);
  const trimmed = name.trim();
  const nameProblem = standaloneNameProblem(name, takenNames);
  const line = launcherLine(desktop !== null, launcher, app);
  const primary = standalonePrimary(line, app);
  // Nothing to draw for an app that keeps the plugin's missing icon: the desktop's own fallback, seeded by the app's id.
  const fallback = app && choice.kind === 'plugin' ? badgeLogo(app.name, app.id) : badgeLogo(trimmed || '?', seed);
  const image = logoChoiceImage(choice, { name: trimmed, seed, app, pluginIcon: eligible?.icon ?? null }) ?? fallback;
  // The plugin's icon picked again for an app that already wears it changes nothing.
  const logoChanged = !app || (choice.kind !== 'current' && !(choice.kind === 'plugin' && app.logo === eligible?.icon));
  const dirty = !app || name !== app.name || logoChanged;
  const formReady = eligible !== null && nameProblem === null && !(choice.kind === 'generated' && !choice.dataUrl);

  const readLauncher = async (id: string): Promise<void> => {
    if (!desktop) return;
    try { setLauncher(await desktop.state(id)); } catch { setLauncher(null); }
  };

  /** Writes the launchers of app `id` here; where that left it, or `null` with the reason on screen. */
  const installLaunchers = async (id: string): Promise<Placed | null> => {
    if (!desktop) return 'browser';
    let placed: Placed | null = null;
    let problem: string | null;
    try {
      const outcome = await desktop.install(id);
      // A desktop that writes no launcher on this system: the app still opens from Timon, nothing failed.
      placed = outcome.status === 'unsupported' ? 'unsupported' : 'installed';
      problem = outcome.status === 'unsupported' ? null : installOutcomeProblem(outcome);
    } catch {
      problem = 'pluginsPage.standalone.error.failed';
    }
    await readLauncher(id);
    if (problem) { setError(t(problem)); return null; }
    return placed;
  };

  /** Records the app, or the changes made to it; its id, or `null` with the refusal on screen. */
  const record = async (): Promise<string | null> => {
    if (!eligible || nameProblem) return null;
    const logo = logoChanged ? logoChoiceBody(choice, name, seed) : undefined;
    if (!app) {
      const res = await standaloneApi.create({ pluginId, name, ...(logo === undefined ? {} : { logo }) });
      if (!res.ok) { setError(apiErrorMessage(res.body, { status: res.status })); return null; }
      resync.current = true;
      onChanged();
      return res.body.id;
    }
    if (dirty) {
      const res = await standaloneApi.update(app.id, { ...(name !== app.name ? { name } : {}), ...(logo === undefined ? {} : { logo }) });
      if (!res.ok) { setError(apiErrorMessage(res.body, { status: res.status })); return null; }
      resync.current = true;
      onChanged();
    }
    return app.id;
  };

  /** "Install" and "Install on this computer": the record, then the launcher, then the confirmation. */
  const install = async (): Promise<void> => {
    setBusy('install');
    setError(null);
    try {
      const id = app && !eligible ? app.id : await record();
      if (!id) return;
      const placed = await installLaunchers(id);
      if (!placed) return;
      setDone({ id, name: app && !eligible ? app.name : name, icon: image, placed });
    } finally {
      setBusy(null);
    }
  };

  const update = async (): Promise<void> => {
    if (!app) return;
    setBusy('update');
    setError(null);
    try {
      if (!(await record())) return;
      // A launcher already here carries the new name and logo; none is written where there was none.
      if ((line === 'installed' || line === 'missing') && !(await installLaunchers(app.id))) return;
      toast.success(t('pluginsPage.standalone.toast.updated', { name }));
    } finally {
      setBusy(null);
    }
  };

  const repair = async (): Promise<void> => {
    if (!app) return;
    setBusy('repair');
    setError(null);
    try {
      if (await installLaunchers(app.id)) toast.success(t('pluginsPage.standalone.toast.repaired', { name: app.name }));
    } finally {
      setBusy(null);
    }
  };

  const uninstall = async (): Promise<void> => {
    if (!app) return;
    if (!confirmUninstall) { setConfirmUninstall(true); return; }
    setBusy('uninstall');
    setError(null);
    try {
      // The launchers first: the desktop reads the app's name to find a shortcut whose record was lost.
      if (desktop) {
        let problem: string | null;
        try {
          const outcome = await desktop.uninstall(app.id);
          problem = outcome.status === 'unsupported' ? null : installOutcomeProblem(outcome);
        } catch {
          problem = 'pluginsPage.standalone.error.failed';
        }
        if (problem) { setError(t(problem)); return; }
      }
      const res = await standaloneApi.remove(app.id);
      if (!res.ok && res.status !== 404) { setError(apiErrorMessage(res.body, { status: res.status })); return; }
      toast.success(t('pluginsPage.standalone.toast.uninstalled', { name: app.name }));
      onChanged();
      onOpenChange(false);
    } finally {
      setBusy(null);
      setConfirmUninstall(false);
    }
  };

  /** Opens the app: its own window on the desktop, a tab in a browser. `close`: the dialog goes once it opened. */
  const openApp = async (id: string | undefined, close: boolean): Promise<void> => {
    if (!id) return;
    if (!desktop) {
      window.open(standaloneWindowRoute(id), '_blank', 'noopener');
      if (close) onOpenChange(false);
      return;
    }
    setBusy('open');
    setError(null);
    try {
      const { opened } = await desktop.open(id).catch(() => ({ opened: false }));
      if (!opened) setError(t('pluginsPage.standalone.error.open'));
      else if (close) onOpenChange(false);
    } finally {
      setBusy(null);
    }
  };

  const generate = async (): Promise<void> => {
    setBusy('drafts');
    setError(null);
    try {
      const res = await standaloneApi.logoDrafts({
        pluginId,
        ...(trimmed && !nameProblem ? { name } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(style ? { style } : {}),
      });
      if (!res.ok) { setError(apiErrorMessage(res.body, { status: res.status })); return; }
      const next = readLogoDrafts(res.body);
      setDrafts(next);
      if (next[0]) setChoice({ kind: 'generated', dataUrl: next[0] });
    } finally {
      setBusy(null);
    }
  };

  const pick = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    const read = await readLogoFile(file);
    if (!read.ok) { setUploadError(t(`pluginsPage.standalone.upload.${read.problem}`)); return; }
    setUploadError(null);
    setUpload({ dataUrl: read.dataUrl, fileName: file.name });
    setChoice({ kind: 'upload', dataUrl: read.dataUrl });
  };

  const locked = busy === 'install' || busy === 'update' || busy === 'uninstall';
  const working = (label: string): ReactNode => (
    <>
      <Loader2 aria-hidden className="size-4 animate-spin" />
      {label}
    </>
  );

  if (done) {
    const openLabel = t(done.placed === 'browser' ? 'pluginsPage.standalone.openTab' : 'pluginsPage.standalone.open');
    return (
      <Dialog open={open} onOpenChange={(next) => { if (busy !== 'open') onOpenChange(next); }}>
        <DialogContent className="grid-cols-[minmax(0,1fr)] gap-0 p-0 sm:max-w-sm" data-standalone-install="done">
          <DialogHeader className="items-center gap-3 space-y-0 px-5 pb-2 pt-8 text-center sm:text-center">
            <AppIconImage src={done.icon} size={64} className="rounded-xl" />
            <DialogTitle className="text-base">
              {t(done.placed === 'browser' ? 'pluginsPage.standalone.done.recorded' : 'pluginsPage.standalone.done.installed', { name: done.name })}
            </DialogTitle>
            <DialogDescription className="m-0 text-xs">{t(`pluginsPage.standalone.done.where.${done.placed}`)}</DialogDescription>
          </DialogHeader>
          {error ? <div className="px-5 pt-3"><ErrorLine message={error} /></div> : null}
          <DialogFooter className="flex-row flex-wrap items-center justify-end gap-2 p-5 pt-4 sm:space-x-0">
            <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => onOpenChange(false)}>{t('common.close')}</Button>
            {/* The button that installed is gone: the focus goes to the next gesture, not to the dialog's frame. */}
            <Button type="button" autoFocus disabled={busy !== null} onClick={() => void openApp(done.id, true)}>
              {busy === 'open' ? working(openLabel) : openLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const title = app ? app.name : t('pluginsPage.standalone.title');
  const openLabel = t(line === 'browser' ? 'pluginsPage.standalone.openTab' : 'pluginsPage.standalone.open');
  const installLabel = t(primary === 'installHere' ? 'pluginsPage.standalone.installHere' : 'pluginsPage.standalone.install');
  // The list read again mid-install already holds the app: neither "not on this computer" nor
  // "Uninstall" belongs to a gesture that is still writing the launcher.
  const installing = busy === 'install';
  const status = installing ? null : statusLine(line, app);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!locked) onOpenChange(next); }}>
      {/* A column whose form alone shrinks and scrolls: the header, the status line, an error and the
          buttons keep their height on a short screen. A native scroller, because a Radix ScrollArea
          only scrolls inside a box of a definite height, which a shrunk flex item is not. */}
      <DialogContent className="flex max-h-[min(92vh,820px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg" data-standalone-install={line}>
        <DialogHeader className="shrink-0 flex-row items-center gap-3 space-y-0 p-5 pb-3 pr-12 text-left">
          <AppIconImage src={image} size={40} className="rounded-lg" />
          <div className="min-w-0">
            <DialogTitle className="truncate text-base">{title}</DialogTitle>
            <DialogDescription className="m-0 truncate text-xs">{eligible?.label ?? pluginId}</DialogDescription>
          </div>
        </DialogHeader>

        {eligible ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-standalone-form>
            <div className="flex flex-col gap-5 px-5 pb-4 pt-2">
              <ProviderSection title={t('pluginsPage.standalone.name')}>
                <div className="space-y-1.5 p-2">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={STANDALONE_APP_NAME_MAX * 2}
                    aria-label={t('pluginsPage.standalone.name')}
                    aria-invalid={nameProblem !== null}
                    className="bg-background"
                    disabled={locked}
                  />
                  {nameProblem ? (
                    <p className="m-0 px-1 text-xs text-destructive" role="alert">
                      {t(`pluginsPage.standalone.nameProblem.${nameProblem}`, { max: STANDALONE_APP_NAME_MAX })}
                    </p>
                  ) : null}
                </div>
              </ProviderSection>

              <ProviderSection title={t('pluginsPage.standalone.logo')}>
                <div role="radiogroup" aria-label={t('pluginsPage.standalone.logo')} className="flex flex-col gap-0.5">
                  {app && app.logo !== null && app.logo !== eligible.icon ? (
                    <LogoOption
                      selected={choice.kind === 'current'}
                      onSelect={() => setChoice({ kind: 'current' })}
                      preview={app.logo}
                      title={t('pluginsPage.standalone.logoCurrent')}
                    />
                  ) : null}
                  <LogoOption
                    selected={choice.kind === 'plugin'}
                    onSelect={() => setChoice({ kind: 'plugin' })}
                    preview={eligible.icon}
                    disabled={!eligible.icon}
                    title={t('pluginsPage.standalone.logoPlugin')}
                    status={eligible.icon ? null : t('pluginsPage.standalone.logoPluginNone')}
                  />
                  <LogoOption
                    selected={choice.kind === 'generated'}
                    onSelect={() => setChoice(drafts[0] ? { kind: 'generated', dataUrl: drafts[0] } : { kind: 'generated', dataUrl: '' })}
                    preview={choice.kind === 'generated' && choice.dataUrl ? choice.dataUrl : null}
                    icon={<Sparkles className="size-4" aria-hidden />}
                    title={t('pluginsPage.standalone.logoGenerate')}
                    status={busy === 'drafts' ? t('pluginsPage.standalone.generating') : null}
                  >
                    {choice.kind === 'generated' ? (
                      <div className="space-y-3">
                        <Input
                          value={description}
                          onChange={(e) => setDescription(e.target.value.slice(0, LOGO_DRAFT_DESCRIPTION_MAX))}
                          placeholder={t('pluginsPage.standalone.describe')}
                          aria-label={t('pluginsPage.standalone.describe')}
                          className="bg-background"
                          disabled={busy === 'drafts'}
                        />
                        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('pluginsPage.standalone.style')}>
                          {LOGO_DRAFT_STYLES.map((s) => (
                            <button
                              key={s}
                              type="button"
                              aria-pressed={style === s}
                              onClick={() => setStyle(style === s ? null : s)}
                              className={cn(
                                'rounded-full px-2.5 py-1 text-xs transition-colors',
                                style === s ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {t(`pluginsPage.standalone.styles.${s}`)}
                            </button>
                          ))}
                          <Button type="button" size="sm" className="ml-auto h-7" disabled={busy !== null} onClick={() => void generate()}>
                            {t(drafts.length ? 'pluginsPage.standalone.generateAgain' : 'pluginsPage.standalone.generate')}
                          </Button>
                        </div>
                        {drafts.length > 0 ? (
                          <div className="flex gap-2" role="radiogroup" aria-label={t('pluginsPage.standalone.drafts')}>
                            {drafts.map((draft, i) => {
                              const chosen = choice.kind === 'generated' && choice.dataUrl === draft;
                              return (
                                <button
                                  key={draft}
                                  type="button"
                                  role="radio"
                                  aria-checked={chosen}
                                  aria-label={t('pluginsPage.standalone.draft', { n: i + 1 })}
                                  onClick={() => setChoice({ kind: 'generated', dataUrl: draft })}
                                  className={cn(
                                    'flex size-16 items-center justify-center rounded-lg bg-background ring-2 transition-shadow',
                                    chosen ? 'ring-primary' : 'ring-transparent hover:ring-border',
                                  )}
                                >
                                  <AppIconImage src={draft} size={48} />
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </LogoOption>
                  <LogoOption
                    selected={choice.kind === 'upload'}
                    onSelect={() => (upload ? setChoice({ kind: 'upload', dataUrl: upload.dataUrl }) : picker.current?.click())}
                    preview={upload?.dataUrl ?? null}
                    icon={<ImagePlus className="size-4" aria-hidden />}
                    title={t('pluginsPage.standalone.logoUpload')}
                    status={uploadError ?? upload?.fileName ?? t('pluginsPage.standalone.uploadHint')}
                    statusTone={uploadError ? 'error' : 'muted'}
                    action={upload ? (
                      <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => picker.current?.click()}>
                        {t('pluginsPage.standalone.uploadChange')}
                      </button>
                    ) : null}
                  />
                  <LogoOption
                    selected={choice.kind === 'badge'}
                    onSelect={() => setChoice({ kind: 'badge' })}
                    preview={badgeLogo(trimmed || '?', seed)}
                    title={t('pluginsPage.standalone.logoBadge')}
                  />
                </div>
                <input
                  ref={picker}
                  type="file"
                  accept="image/png,image/svg+xml,.png,.svg"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }}
                />
              </ProviderSection>

              <ProviderSection title={t('pluginsPage.standalone.preview')}>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2" data-standalone-preview>
                  <PreviewTile src={image} dark={false} label={t('pluginsPage.standalone.previewLight')} />
                  <PreviewTile src={image} dark label={t('pluginsPage.standalone.previewDark')} />
                </div>
              </ProviderSection>
            </div>
          </div>
        ) : null}

        {/* Outside the scrolling area: where the app stands here, and what went wrong, are always in sight. */}
        <div className="flex shrink-0 flex-col gap-2 px-5 pt-3">
          {status ? (
            <p className="m-0 flex min-w-0 items-center gap-2 text-xs text-muted-foreground" data-launcher={line} role="status">
              {line === 'installed' && app?.available ? <Check aria-hidden className="size-3.5 shrink-0" /> : null}
              <span className="min-w-0 flex-1 truncate">{app && !app.available ? t('pluginsPage.standalone.unavailable') : t(status)}</span>
              {line === 'missing' ? (
                <Button type="button" variant="link" size="sm" className="h-auto shrink-0 p-0 text-xs" disabled={busy !== null} onClick={() => void repair()}>
                  {busy === 'repair' ? t('pluginsPage.standalone.repairing') : t('pluginsPage.standalone.repair')}
                </Button>
              ) : null}
            </p>
          ) : null}
          {error ? <ErrorLine message={error} /> : null}
        </div>

        <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-end gap-2 p-5 pt-3 sm:space-x-0">
          {app && !installing ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mr-auto text-destructive hover:text-destructive"
              disabled={busy !== null}
              onClick={() => void uninstall()}
            >
              {busy === 'uninstall'
                ? working(t('pluginsPage.standalone.uninstalling'))
                : t(confirmUninstall ? 'pluginsPage.standalone.uninstallConfirm' : 'pluginsPage.standalone.uninstall')}
            </Button>
          ) : null}
          {primary === 'open' && eligible ? (
            <Button type="button" variant="outline" disabled={busy !== null || !formReady || !dirty} onClick={() => void update()}>
              {busy === 'update' ? working(t('pluginsPage.standalone.updating')) : t('pluginsPage.standalone.update')}
            </Button>
          ) : null}
          {primary === 'open' ? (
            <Button type="button" disabled={busy !== null || !app?.available} onClick={() => void openApp(app?.id, false)}>
              {busy === 'open' ? working(openLabel) : openLabel}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={busy !== null || (eligible ? !formReady : false)}
              onClick={() => void install()}
            >
              {busy === 'install' ? working(t('pluginsPage.standalone.installing')) : installLabel}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The key of the line saying where the app stands on this computer, or `null` when there is nothing to say. */
function statusLine(line: LauncherLine, app: StandaloneInstallView['app']): string | null {
  if (!app) {
    if (line === 'browser') return 'pluginsPage.standalone.status.browserOffer';
    if (line === 'unsupported') return 'pluginsPage.standalone.status.unsupportedOffer';
    return null;
  }
  return `pluginsPage.standalone.row.${line}`;
}

function ErrorLine({ message }: { message: string }): ReactElement {
  return <p className="m-0 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">{message}</p>;
}

function LogoOption({ selected, onSelect, preview, icon, title, status, statusTone = 'muted', disabled, action, children }: {
  selected: boolean;
  onSelect: () => void;
  preview: string | null;
  icon?: ReactNode;
  title: string;
  status?: string | null;
  statusTone?: 'muted' | 'error';
  disabled?: boolean;
  action?: ReactNode;
  children?: ReactNode;
}): ReactElement {
  return (
    <div className={cn('rounded-lg transition-colors', selected ? 'bg-background shadow-sm' : 'hover:bg-background/60')}>
      <div className="flex items-center gap-3 px-3 py-2">
        <button
          type="button"
          role="radio"
          aria-checked={selected}
          disabled={disabled}
          onClick={onSelect}
          className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
            {preview ? <AppIconImage src={preview} size={28} /> : icon ?? null}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{title}</span>
            {status ? (
              <span className={cn('block truncate text-xs', statusTone === 'error' ? 'text-destructive' : 'text-muted-foreground')}>{status}</span>
            ) : null}
          </span>
        </button>
        {action}
        <Check aria-hidden className={cn('size-4 shrink-0 text-primary', selected ? 'opacity-100' : 'opacity-0')} />
      </div>
      {children ? <div className="px-3 pb-3 pl-14">{children}</div> : null}
    </div>
  );
}

const PREVIEW_SIZES = [16, 32, 128] as const;

function PreviewTile({ src, dark, label }: { src: string; dark: boolean; label: string }): ReactElement {
  return (
    <figure
      className={cn('m-0 flex flex-col items-center gap-3 rounded-lg p-3', dark ? 'bg-neutral-900 text-neutral-400' : 'bg-white text-neutral-500')}
      aria-label={label}
    >
      <div className="flex items-end gap-2">
        {PREVIEW_SIZES.map((size) => (
          <AppIconImage key={size} src={src} size={size} />
        ))}
      </div>
      <figcaption className="text-[11px] tabular-nums">{PREVIEW_SIZES.map((s) => `${s}`).join(' · ')} px</figcaption>
    </figure>
  );
}
