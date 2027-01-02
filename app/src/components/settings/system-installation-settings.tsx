'use client';

import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Download, MoreHorizontal } from 'lucide-react';
import { CommandToRun } from '@/components/command-to-run';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { cn } from '@/components/kit/cn';
import { CodeBlock } from '@/components/kit/conversation/code-block';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { Menu } from '@/components/kit/overlays/menu';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PaneNote, PaneSkeleton, RowStatus, SettingsSubpageView } from '@/components/settings/settings-pane';
import { desktopBridge } from '@/lib/desktop';
import { t } from '@/lib/i18n';
import {
  diagnosticFileName, listenLabel, serviceState, sessionModeView, versionGap, type DiagnosticReport, type ServiceSessionMode, type SystemInfo,
} from '@/lib/system-info';
import { apiErrorMessage } from '@/lib/api-error';

/**
 * Settings › System › Installation (TODO #333): how this Timon runs on the
 * machine — versions, paths, daemon, service, export and import. Superadmin
 * only, on the tab (`settings-layout.ts`) and on the route. Read-only except
 * the two gestures the daemon already owns: the service install of the
 * onboarding, and the export.
 */
export function SystemInstallationSettings(): ReactElement {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [desktopVersion, setDesktopVersion] = useState<string | null>(null);
  /** The page shown over the rows; `refused`: the clipboard was, the text is there to select. */
  const [page, setPage] = useState<'import' | { report: string; refused: boolean } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/ui/system', { cache: 'no-store' });
    if (response.status === 401 || response.status === 403) { setState('forbidden'); return; }
    if (!response.ok) { setState('error'); return; }
    setInfo(await response.json() as SystemInfo);
    setState('ready');
  }, []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let active = true;
    desktopBridge()?.appInfo?.()
      .then((value) => { if (active) setDesktopVersion(value.version); })
      .catch(() => { /* an older desktop: the version stays unknown */ });
    return () => { active = false; };
  }, []);

  if (state === 'loading') return <PaneSkeleton rows={5} />;
  if (state === 'forbidden') return <PaneNote>{t('systemSettings.forbidden')}</PaneNote>;
  if (state === 'error' || !info) return <PaneNote role="alert">{t('systemSettings.loadError')}</PaneNote>;

  const inDesktop = desktopBridge() !== null;
  const gap = versionGap(info.version, desktopVersion);
  const listen = listenLabel(info.daemon.listen.address, info.daemon.listen.port);
  if (page === 'import') return <ImportPage info={info} onBack={() => setPage(null)} />;
  if (page) {
    return (
      <SettingsSubpageView title={t('systemSettings.supportTitle')} parent={t('settingsDialog.tab.system.installation')} onBack={() => setPage(null)}>
        {page.refused && <p role="alert" className="m-0 px-1 text-kit-small text-kit-destructive">{t('systemSettings.reportCopyFailed')}</p>}
        <CodeBlock code={page.report} className="[&_pre]:whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]" />
      </SettingsSubpageView>
    );
  }

  return (
    <>
      <SupportGroup desktopVersion={desktopVersion} onShow={(report, refused) => setPage({ report, refused })} />

      <ServiceGroup info={info} onChanged={load} />

      <SettingsSection title={t('systemSettings.versionTitle')}>
        <Fact label={t('systemSettings.daemonVersion')} value={info.version} />
        {inDesktop && (
          <Fact label={t('systemSettings.desktopVersion')} value={desktopVersion ?? t('systemSettings.unknown')}
            below={gap && info.service.installed && <div className="px-2"><CommandToRun command={info.service.command} /></div>}>
            {gap && <Warning>{t('systemSettings.versionGap', { daemon: info.version, desktop: desktopVersion ?? '' })}</Warning>}
          </Fact>
        )}
        <Fact label={t('systemSettings.dataVersion')} value={info.dataVersion ?? t('systemSettings.unknown')}>
          {/* Only a packaged daemon asks before updating the data; an unmarked one
              is already flagged under Daemon, a source checkout has no gate. */}
          {info.daemon.packaged && info.dataVersionOrder !== null && info.dataVersionOrder !== 0 && (
            <Warning>
              {t(info.dataVersionOrder < 0 ? 'systemSettings.dataBehind' : 'systemSettings.dataAhead', {
                data: info.dataVersion ?? '',
                version: info.version,
              })}
            </Warning>
          )}
        </Fact>
        <Fact label={t('systemSettings.license')}>
          {t('systemSettings.licenseValue', {
            edition: info.license.edition,
            plan: info.license.plan ?? '—',
            status: info.license.status === 'valid' ? t('systemSettings.licenseValid') : t('systemSettings.licenseNone'),
            channel: info.license.channel,
          })}
        </Fact>
        <Fact label={t('systemSettings.os')}>{[info.os.name, info.os.release, info.os.arch].filter(Boolean).join(' · ')}</Fact>
        <Fact label={t('systemSettings.runtime')}>
          {info.runtime.electron
            ? t('systemSettings.runtimeElectron', { node: info.runtime.node, electron: info.runtime.electron })
            : t('systemSettings.runtimeNode', { node: info.runtime.node })}
        </Fact>
        {inDesktop && desktopBridge()?.openAbout && (
          <SettingsRow variant="link" title={t('systemSettings.openAbout')}
            onOpen={() => void desktopBridge()?.openAbout?.().catch(() => { /* refused only outside the Timon window, where this pane never runs */ })} />
        )}
      </SettingsSection>

      <SettingsSection title={t('systemSettings.daemonTitle')}>
        <Fact label={t('systemSettings.mode')}>
          {t(`systemSettings.modeValue.${info.daemon.mode}`)}
          {info.daemon.packagedRuntime && !info.daemon.packaged && <Warning>{t('systemSettings.unmarked')}</Warning>}
        </Fact>
        <Fact label={t('systemSettings.packaged')} value={t(info.daemon.packaged ? 'systemSettings.yes' : 'systemSettings.no')} />
        <Fact label={t('systemSettings.listen')} value={listen.address}>
          {listen.everywhere && t('systemSettings.listenEverywhere')}
        </Fact>
        {info.daemon.app.servedByDaemon
          ? <Fact label={t('systemSettings.webApp')} value={`${info.daemon.app.host}:${info.daemon.app.port}`} />
          : <Fact label={t('systemSettings.webApp')}>{t('systemSettings.webAppExternal')}</Fact>}
        <Fact label={t('systemSettings.pid')} value={String(info.daemon.pid)} />
      </SettingsSection>

      <SettingsSection title={t('systemSettings.pathsTitle')}>
        <Fact label={t('systemSettings.installDir')}><Path value={info.paths.installDir} /></Fact>
        <Fact label={t('systemSettings.home')}><Path value={info.paths.home} /></Fact>
        <Fact label={t('systemSettings.configFile')}><Path value={info.paths.configFile} /></Fact>
        {info.paths.logs && (
          <Fact label={t('systemSettings.logsFolder')}>
            <Path value={info.paths.logs} />
            <span className="block">{t('systemSettings.logsFolderHint')}</span>
          </Fact>
        )}
        {info.paths.log.kind === 'journal' ? (
          <Fact label={t('systemSettings.log')}
            below={<div className="px-2"><CommandToRun command={info.paths.log.command} label={t('systemSettings.logJournal')} /></div>} />
        ) : (
          <Fact label={t('systemSettings.log')}>
            {info.paths.log.kind === 'file'
              ? <Path value={info.paths.log.path} />
              : t(info.daemon.mode === 'embedded' ? 'systemSettings.logEmbedded' : 'systemSettings.logConsole')}
          </Fact>
        )}
      </SettingsSection>

      <DataGroup onImport={() => setPage('import')} />
    </>
  );
}

function ServiceGroup({ info, onChanged }: { info: SystemInfo; onChanged: () => Promise<void> }): ReactElement {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean; command: string | null } | null>(null);
  const { service } = info;
  const current = serviceState(service);

  async function install(): Promise<void> {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/ui/system/service', { method: 'POST' });
      const answer = await response.json().catch(() => ({})) as {
        ok?: boolean; installed?: boolean; running?: boolean; reason?: string | null; error?: string; command?: string | null;
      };
      if (!response.ok) {
        setMessage({ text: answer.reason ?? apiErrorMessage(answer, t('systemSettings.serviceFailed')), ok: false, command: answer.command ?? null });
      } else if (answer.installed) {
        setMessage({ text: t(answer.running ? 'systemSettings.serviceInstalledRunning' : 'systemSettings.serviceInstalledNext'), ok: true, command: null });
      } else {
        setMessage({ text: answer.reason ?? t('systemSettings.serviceFailed'), ok: false, command: answer.command ?? null });
      }
      await onChanged();
    } catch (error) {
      setMessage({ text: (error as Error).message, ok: false, command: null });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection title={t('systemSettings.serviceTitle')}>
      <SettingsRow
        variant="action"
        title={t('systemSettings.serviceStatus')}
        description={<>
          <RowStatus state={SERVICE_STATE[current]}>{t(`systemSettings.serviceState.${current}`)}</RowStatus>
          {current === 'stopped' && info.daemon.mode === 'embedded' && <span className="block">{t('systemSettings.serviceNextLaunch')}</span>}
          {service.reason && <span className="block">{service.reason}</span>}
          {service.action && <span className="block">{t(service.action === 'install' ? 'systemSettings.installWhy' : 'systemSettings.repairWhy')}</span>}
        </>}
        control={service.action && service.actionHere ? () => (
          <Button size="sm" variant={current === 'running' ? 'secondary' : 'primary'} loading={busy} onClick={() => void install()}>
            {t(busy
              ? 'systemSettings.serviceBusy'
              : service.action === 'install' ? 'systemSettings.installService' : 'systemSettings.repairService')}
          </Button>
        ) : undefined}
        below={(message || (service.action && !service.actionHere)) && (
          <div className="flex flex-col gap-2 px-2">
            {service.action && !service.actionHere && <CommandToRun command={service.command} label={t('systemSettings.serviceFromTerminal')} />}
            {message && <Outcome message={message} />}
          </div>
        )}
      />
      {service.installed && <SessionModeRow service={service} onChanged={onChanged} />}
      {service.name && service.supervisor && (
        <Fact label={t(`systemSettings.supervisor.${service.supervisor}`)}><Path value={service.name} /></Fact>
      )}
      {service.windows && (
        <Fact label={t('systemSettings.windowsRevision')}
          value={t('systemSettings.windowsRevisionValue', { revision: service.windows.revision ?? '—', expected: service.windows.expected })}>
          {service.windows.launcherMarked === false && t('systemSettings.windowsUnmarked')}
        </Fact>
      )}
    </SettingsSection>
  );
}

/**
 * Does the service keep running once the user logs out? This row shows what the machine does and offers
 * the one gesture that flips it. On Linux, stopping at logout turns lingering
 * off for the whole account: the row says so before the click and after it.
 */
function SessionModeRow({ service, onChanged }: { service: SystemInfo['service']; onChanged: () => Promise<void> }): ReactElement | null {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean; command: string | null } | null>(null);
  const view = sessionModeView(service);
  if (view.kind === 'hidden') return null;
  // Linux "stop at logout" is `loginctl disable-linger`, which is account-wide.
  const lingerGoesOff = service.supervisor === 'systemd-user' && view.next === 'session';

  async function change(mode: ServiceSessionMode): Promise<void> {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/ui/system/service/session-mode', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const answer = await response.json().catch(() => ({})) as { ok?: boolean; reason?: string | null; error?: string; command?: string | null };
      if (response.ok && answer.ok) {
        setMessage(answer.command
          ? { text: t('systemSettings.sessionModeTerminal'), ok: true, command: answer.command }
          : { text: t(lingerGoesOff && mode === 'session' ? 'systemSettings.sessionModeSavedLinger' : 'systemSettings.sessionModeSaved'), ok: true, command: null });
      } else {
        setMessage({ text: answer.reason ?? apiErrorMessage(answer, t('systemSettings.sessionModeFailed')), ok: false, command: null });
      }
      await onChanged();
    } catch (error) {
      setMessage({ text: (error as Error).message, ok: false, command: null });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsRow
      variant="select"
      title={t('systemSettings.loggedOut')}
      description={<>
        {t(view.keeps ? 'systemSettings.loggedOutKeeps' : 'systemSettings.loggedOutStops')}
        {view.pending && <span className="block">{t('systemSettings.loggedOutPending')}</span>}
        {lingerGoesOff && !message && <Warning>{t('systemSettings.stopAtLogoutLinger')}</Warning>}
      </>}
      control={() => (
        <Button size="sm" disabled={busy} onClick={() => void change(view.next)}>
          {t(view.next === 'always' ? 'systemSettings.keepRunning' : 'systemSettings.stopAtLogout')}
        </Button>
      )}
      below={message && <div className="px-2"><Outcome message={message} /></div>}
    />
  );
}

/**
 * The support report (TODO #343): the same text as the desktop's error boxes
 * and `timon doctor --report`, fetched on demand — it runs the doctor, which
 * can take seconds. Logs in it are newest first; the files stay chronological.
 */
function SupportGroup({ desktopVersion, onShow }: {
  desktopVersion: string | null;
  /** Opens the text of the report on a page of its own. */
  onShow: (text: string, refused: boolean) => void;
}): ReactElement {
  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const bridge = desktopBridge();

  async function load(): Promise<DiagnosticReport | null> {
    if (report) return report;
    setBusy(true);
    try {
      const query = desktopVersion ? `?app=${encodeURIComponent(desktopVersion)}` : '';
      const response = await fetch(`/api/ui/system/diagnostic${query}`, { cache: 'no-store' });
      const body = await response.json().catch(() => ({})) as Partial<DiagnosticReport> & { error?: string };
      if (!response.ok || typeof body.text !== 'string') {
        setMessage({ text: apiErrorMessage(body, t('systemSettings.reportFailed')), ok: false });
        return null;
      }
      const loaded = { text: body.text, findings: body.findings ?? [] };
      setReport(loaded);
      return loaded;
    } catch (error) {
      setMessage({ text: (error as Error).message, ok: false });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function copy(): Promise<void> {
    setMessage(null);
    const loaded = await load();
    if (!loaded) return;
    try {
      await navigator.clipboard.writeText(loaded.text);
      setMessage({ text: t('systemSettings.reportCopied'), ok: true });
    } catch {
      // The page it opens holds the text, to select by hand.
      onShow(loaded.text, true);
    }
  }

  async function save(): Promise<void> {
    setMessage(null);
    const loaded = await load();
    if (!loaded) return;
    const url = URL.createObjectURL(new Blob([loaded.text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = diagnosticFileName(new Date());
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage({ text: t('systemSettings.reportSaved', { name: link.download }), ok: true });
  }

  async function show(): Promise<void> {
    setMessage(null);
    const loaded = await load();
    if (loaded) onShow(loaded.text, false);
  }

  async function openLogs(): Promise<void> {
    setMessage(null);
    const failure = await bridge?.openLogsFolder?.().catch((error: Error) => error.message);
    if (failure) setMessage({ text: failure, ok: false });
  }

  return (
    <SettingsSection>
      <SettingsRow
        variant="action"
        title={t('systemSettings.supportTitle')}
        description={<>
          {t('systemSettings.supportWhy')}
          {report && (report.findings.length
            ? report.findings.map((finding) => <Warning key={finding.id}>{finding.text}</Warning>)
            : <span className="block"><RowStatus state="done">{t('systemSettings.findingsNone')}</RowStatus></span>)}
        </>}
        aside={(
          <Menu title={t('systemSettings.supportTitle')} groups={[{ items: [{ label: t('systemSettings.saveReport'), icon: <Download />, onSelect: () => void save() }] }]}
            trigger={<IconButton size="sm" icon={<MoreHorizontal />} className="text-kit-muted-foreground" disabled={busy} aria-label={t('providerPage.more')} />} />
        )}
        control={() => <Button size="sm" loading={busy} onClick={() => void copy()}>{t(busy ? 'systemSettings.reportPreparing' : 'systemSettings.copyReport')}</Button>}
        below={message && <div className="px-2"><Outcome message={message} /></div>}
      />
      <SettingsRow variant="link" title={t('systemSettings.showReport')} disabled={busy} onOpen={() => void show()} />
      {bridge?.openLogsFolder && <SettingsRow variant="link" title={t('systemSettings.openLogs')} onOpen={() => void openLogs()} />}
    </SettingsSection>
  );
}

/** Importing replaces the database, so it runs in a terminal while Timon is stopped: the page holds the steps. */
function ImportPage({ info, onBack }: { info: SystemInfo; onBack: () => void }): ReactElement {
  return (
    <SettingsSubpageView title={t('systemSettings.import')} parent={t('settingsDialog.tab.system.installation')} onBack={onBack}>
      <p className="m-0 px-1 text-kit-ui text-kit-foreground-2">{t(info.service.installed ? 'systemSettings.importWhy' : 'systemSettings.importWhyEmbedded')}</p>
      <ol className="m-0 flex list-none flex-col gap-2 rounded-kit-card bg-kit-surface-1 px-4 pb-4 pt-2">
        {info.importCommands.map((command) => (
          <li key={command}><CommandToRun command={command} label={t('systemSettings.importStep')} /></li>
        ))}
      </ol>
    </SettingsSubpageView>
  );
}

function DataGroup({ onImport }: { onImport: () => void }): ReactElement {
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<{ text: string; ok: boolean } | null>(null);

  async function exportData(): Promise<void> {
    setExporting(true);
    setExported(null);
    try {
      const response = await fetch('/api/ui/export', { method: 'POST' });
      const result = await response.json().catch(() => ({})) as { ok?: boolean; out?: string; error?: string };
      setExported(response.ok && result.ok && result.out
        ? { text: t('systemSettings.exported', { path: result.out }), ok: true }
        : { text: apiErrorMessage(result, t('systemSettings.exportFailed')), ok: false });
    } catch (error) {
      setExported({ text: (error as Error).message, ok: false });
    } finally {
      setExporting(false);
    }
  }

  return (
    <SettingsSection title={t('systemSettings.dataTitle')}>
      <SettingsRow
        variant="action"
        title={t('systemSettings.export')}
        description={t('systemSettings.exportWhy')}
        control={() => (
          <Button size="sm" loading={exporting} onClick={() => void exportData()}>{t(exporting ? 'systemSettings.exporting' : 'systemSettings.exportAction')}</Button>
        )}
        below={exported && <div className="px-2"><Outcome message={exported} /></div>}
      />
      <SettingsRow variant="link" title={t('systemSettings.import')} onOpen={onImport} />
    </SettingsSection>
  );
}

const SERVICE_STATE: Readonly<Record<ReturnType<typeof serviceState>, Status>> = {
  unsupported: 'idle',
  absent: 'idle',
  stale: 'waiting',
  console: 'waiting',
  stopped: 'waiting',
  running: 'done',
};

/** Something to read: a short value at the end of the row, a long one under its name. */
function Fact({ label, value, below, children }: { label: string; value?: string; below?: ReactNode; children?: ReactNode }): ReactElement {
  return (
    <SettingsRow
      variant="value"
      title={label}
      description={children || undefined}
      control={value === undefined ? undefined : () => <span className="text-end text-kit-ui tabular-nums text-kit-muted-foreground">{value}</span>}
      below={below}
    />
  );
}

/** What a gesture answered, under its row, and what is left to run by hand. */
function Outcome({ message }: { message: { text: string; ok: boolean; command?: string | null } }): ReactElement {
  return (
    <div role={message.ok ? 'status' : 'alert'}>
      <p className={cn('m-0 text-kit-small [overflow-wrap:anywhere]', message.ok ? 'text-kit-foreground-2' : 'text-kit-destructive')}>{message.text}</p>
      {message.command && <CommandToRun command={message.command} />}
    </div>
  );
}

function Path({ value }: { value: string }): ReactElement {
  return <span className="select-all break-all">{value}</span>;
}

function Warning({ children }: { children: ReactNode }): ReactElement {
  return <span className="block text-kit-warning">{children}</span>;
}
