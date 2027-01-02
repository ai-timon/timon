'use client';

import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { CommandToRun } from '@/components/command-to-run';
import { cn } from '@/components/kit/cn';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PANE_LINK, PaneNote, PaneSkeleton, RowStatus, SettingsSubpageView } from '@/components/settings/settings-pane';
import { t } from '@/lib/i18n';
import { remoteAccessCommands } from '@/lib/remote-access';
import { isSecureOrigin, tailnetUrl, type WebUiAccessReport } from '@/lib/webui-access';

/**
 * Settings › Devices & network › Remote access: where this interface answers,
 * how to reach it from another device through Tailscale, and whether that is
 * safe.
 *
 * Laid out for someone who is not a network engineer: four status rows
 * answer "does it work, is it safe" at a glance, a page of numbered steps
 * walks the remote access and ticks itself off, and the raw facts have a page
 * of their own. Read-only throughout — `app.listen`, `daemon.auth`,
 * `behindTlsProxy` and `trustedProxies` stay editable where they live, and a
 * writable copy here would give two screens the same value to disagree about.
 *
 * Every fact comes from the daemon: this component usually runs in the
 * `timon-app` container, whose only interface is the Docker bridge and where
 * the `tailscale` binary does not exist.
 */
export function WebUiSettings(): ReactElement {
  const [report, setReport] = useState<WebUiAccessReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [page, setPage] = useState<'setup' | 'details' | null>(null);
  // Read after mount: there is no `window` while the page renders on the
  // server, and the origin is the one fact no detection can get wrong.
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => { setHref(window.location.href); }, []);

  const load = useCallback(async () => {
    const response = await fetch('/api/ui/webui-access', { cache: 'no-store' });
    if (response.status === 401 || response.status === 403) { setState('forbidden'); return; }
    if (!response.ok) { setState('error'); return; }
    setReport(await response.json() as WebUiAccessReport);
    setState('ready');
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (state === 'loading') return <PaneSkeleton rows={4} />;
  if (state === 'forbidden') return <PaneNote>{t('webuiSettings.forbidden')}</PaneNote>;
  if (state === 'error' || !report) return <PaneNote role="alert">{t('webuiSettings.loadError')}</PaneNote>;
  const back = () => setPage(null);
  if (page === 'setup') return <SetupPage report={report} onBack={back} />;
  if (page === 'details') return <DetailsPage report={report} onBack={back} />;

  const origin = href ? new URL(href).origin : null;
  const secure = isSecureOrigin(href);
  const tailnet = tailnetUrl(report.tailscale.dnsName);
  const { tailscale, security } = report;
  const steps = setupSteps(report);
  const remoteReady = steps.running && steps.published;
  const exposed = !security.daemon.loopbackOnly;
  const securityWarn = security.users === 0
    || security.daemon.auth === 'off'
    || (exposed && !security.daemon.authEnforced);

  return (
    <SettingsSection>
      <Fact label={t('webuiSettings.statusScreen')}>
        <span className="block select-all break-all">{origin ?? '—'}</span>
        {report.app.servedByDaemon
          ? t('webuiSettings.servedByDaemon', { host: report.app.host, port: report.app.port })
          : t('webuiSettings.servedExternally')}
      </Fact>
      <Fact
        label={t('webuiSettings.statusRemote')}
        state={remoteReady ? 'done' : steps.running ? 'waiting' : 'idle'}
        value={remoteReady
          ? t('webuiSettings.remoteReady')
          : !tailscale.installed
            ? t('webuiSettings.remoteAbsent')
            : !steps.running
              ? t('webuiSettings.remoteStopped')
              : tailscale.vpnConnected
                ? t('webuiSettings.remoteConnected')
                : t('webuiSettings.remoteNotPublished')}
      >
        {remoteReady && tailnet && <Address url={tailnet} />}
      </Fact>
      <Fact label={t('webuiSettings.statusSecurity')} state={securityWarn ? 'waiting' : 'done'} value={securityWarn ? t('webuiSettings.securityWarn') : t('webuiSettings.securityOk')}>
        {[
          exposed ? t('webuiSettings.securityExposed') : t('webuiSettings.securityLocalOnly'),
          security.daemon.auth === 'off'
            ? t('webuiSettings.securityLoginOff')
            : security.daemon.authEnforced ? t('webuiSettings.securityLoginRequired') : t('webuiSettings.securityLoginNotEnforced'),
          security.users === 0 ? t('webuiSettings.securityNoAccount') : t('webuiSettings.securityAccounts', { count: security.users }),
        ].join(' · ')}
      </Fact>
      <Fact label={t('webuiSettings.statusApp')} state={secure ? 'done' : 'idle'} value={secure ? t('webuiSettings.appAvailable') : t('webuiSettings.appUnavailable')}>
        {secure ? t('webuiSettings.appSecure') : t('webuiSettings.appInsecure')}
      </Fact>
      <SettingsRow variant="link" title={t('webuiSettings.setupTitle')}
        description={t('webuiSettings.setupProgress', { done: [steps.installed, steps.running, steps.published].filter(Boolean).length, total: 3 })}
        onOpen={() => setPage('setup')} />
      <SettingsRow variant="link" title={t('webuiSettings.detailsTitle')} onOpen={() => setPage('details')} />
    </SettingsSection>
  );
}

/** What the machine already did of the steps. The last one, on the phone, nothing here can see. */
function setupSteps({ tailscale }: WebUiAccessReport): { installed: boolean; running: boolean; published: boolean } {
  return {
    installed: tailscale.installed,
    running: tailscale.installed && (tailscale.state === 'Running' || tailscale.vpnConnected === true),
    published: tailscale.serve.length > 0,
  };
}

function SetupPage({ report, onBack }: { report: WebUiAccessReport; onBack: () => void }): ReactElement {
  const { tailscale } = report;
  const commands = remoteAccessCommands(report.app);
  const tailnet = tailnetUrl(tailscale.dnsName);
  const { running, published } = setupSteps(report);
  return (
    <SettingsSubpageView title={t('webuiSettings.setupTitle')} parent={t('settingsDialog.tab.network.webui')} onBack={onBack}>
      <p className="m-0 px-1 text-kit-ui text-kit-foreground-2">{t('webuiSettings.setupIntro')}</p>
      <ol className="m-0 flex list-none flex-col gap-5 rounded-kit-card bg-kit-surface-1 px-4 py-5">
        <Step n={1} done={tailscale.installed} title={t('webuiSettings.step1Title', { os: osLabel(tailscale.platform) })}>
          {!tailscale.installed && (
            <>
              <Note>{t('webuiSettings.step1NotPhone')}</Note>
              {tailscale.installCommand ? (
                <>
                  <CommandToRun command={tailscale.installCommand} label={t('setupPage.remoteAccessCommandLabel')} />
                  {tailscale.platform === 'darwin' && <Note>{t('webuiSettings.step1MacHint')}</Note>}
                </>
              ) : (
                <Note>{t('webuiSettings.step1Unknown')}</Note>
              )}
              <a className={cn('text-kit-small', PANE_LINK)} href="https://tailscale.com/download" rel="noreferrer noopener" target="_blank">
                {t('setupPage.remoteAccessDownload')}
              </a>
            </>
          )}
        </Step>
        <Step n={2} done={running} title={t('webuiSettings.step2Title')}>
          {!running && (
            <>
              {tailscale.installed && (
                <Note>
                  {tailscale.error
                    ? t('webuiSettings.step2Unreadable', { detail: tailscale.error })
                    : t('webuiSettings.step2State', { state: tailscale.state ?? '—' })}
                </Note>
              )}
              <CommandToRun command={commands.up} label={t('setupPage.remoteAccessCommandLabel')} />
            </>
          )}
        </Step>
        <Step n={3} done={published} title={t('webuiSettings.step3Title')}>
          {/* Kept even once published: re-pointing the handler is the same
              command, and the warning below says it replaces the old one. */}
          {commands.serve ? (
            <>
              <CommandToRun command={commands.serve} label={t('setupPage.remoteAccessCommandLabel')} />
              <Note>{t('setupPage.remoteAccessConsoleHint')}</Note>
            </>
          ) : (
            <Note>{t('setupPage.remoteAccessTargetUnknown')}</Note>
          )}
          {published && <Note>{t('webuiSettings.step3Replace')}</Note>}
          {tailscale.vpnConnected && <Note>{t('webuiSettings.serveUnknown')}</Note>}
        </Step>
        <Step n={4} done={false} title={t('webuiSettings.step4Title')}>
          {tailnet
            ? <Note>{t('webuiSettings.step4Body')} <Address url={tailnet} /></Note>
            : <Note>{t('webuiSettings.step4NoAddress')}</Note>}
        </Step>
      </ol>
    </SettingsSubpageView>
  );
}

function DetailsPage({ report, onBack }: { report: WebUiAccessReport; onBack: () => void }): ReactElement {
  const { tailscale, security } = report;
  return (
    <SettingsSubpageView title={t('webuiSettings.detailsTitle')} parent={t('settingsDialog.tab.network.webui')} onBack={onBack}>
      <SettingsSection>
        <Fact label={t('webuiSettings.detailsAddresses')}>
          {report.addresses.length === 0
            ? <span className="block">{t('webuiSettings.addressesNone')}</span>
            : report.addresses.map((row) => (
              <span key={`${row.iface}-${row.address}`} className="block text-kit-foreground-2"><span className="select-all">{row.address}</span> · {row.iface}</span>
            ))}
          {t('webuiSettings.addressesHint')}
        </Fact>
        {tailscale.dnsName && <Fact label={t('webuiSettings.detailsTailnet')}><span className="select-all break-all">{tailscale.dnsName}</span></Fact>}
        <Fact label={t('webuiSettings.detailsServe')}>
          {tailscale.serve.length > 0
            ? tailscale.serve.map((handler) => <span key={handler.host} className="block break-all text-kit-foreground-2">{handler.host} → {handler.target}</span>)
            : <span className="block">{t(tailscale.vpnConnected ? 'webuiSettings.serveUnknown' : 'webuiSettings.serveNone')}</span>}
          {t('webuiSettings.serveHint')}
        </Fact>
        <Fact label={t('webuiSettings.detailsPublicUrl')}><span className="select-all break-all">{report.app.publicUrl}</span></Fact>
        <Fact label={t('webuiSettings.detailsListener')}>
          {security.daemon.host}:{security.daemon.port}
          {security.daemon.loopbackOnly && ` · ${t('webuiSettings.loopbackOnly')}`}
        </Fact>
        <Fact label={t('webuiSettings.detailsAuth')}>{security.daemon.auth}</Fact>
        <Fact label={t('webuiSettings.detailsCookies')}>{security.behindTlsProxy ? t('webuiSettings.tlsProxyOn') : t('webuiSettings.tlsProxyOff')}</Fact>
        <Fact label={t('webuiSettings.detailsProxies')}>
          {security.trustedProxies.length === 0 ? t('webuiSettings.trustedProxiesNone') : <span className="select-all break-all">{security.trustedProxies.join(', ')}</span>}
        </Fact>
      </SettingsSection>
      <section className="flex flex-col gap-2 px-1 text-kit-small text-kit-muted-foreground">
        <h3 className="m-0 text-kit-ui font-semibold text-kit-foreground-2">{t('webuiSettings.rulesTitle')}</h3>
        <ol className="m-0 flex list-decimal flex-col gap-1 ps-5">
          <li>{t('webuiSettings.rule1')}</li>
          <li>{t('webuiSettings.rule2')}</li>
          <li>{t('webuiSettings.rule3')}</li>
        </ol>
        <p className="m-0">{t('webuiSettings.editHint')}</p>
      </section>
    </SettingsSubpageView>
  );
}

/** One fact: its name, its state in a few words when it has one, then what it means. */
function Fact({ label, state, value, children }: { label: string; state?: Status; value?: string; children?: ReactNode }): ReactElement {
  return (
    <SettingsRow variant="value" title={label} description={<>
      {state && value && <RowStatus state={state}>{value}</RowStatus>}
      {children && <span className="block">{children}</span>}
    </>} />
  );
}

function Address({ url }: { url: string }): ReactElement {
  return <a className={cn('break-all', PANE_LINK)} href={url} rel="noreferrer noopener" target="_blank">{url}</a>;
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children?: ReactNode }): ReactElement {
  return (
    <li className="flex gap-3">
      <span
        className={cn(
          'grid size-6 shrink-0 place-items-center rounded-full text-kit-small font-semibold tabular-nums',
          done ? 'bg-[color:color-mix(in_srgb,var(--kit-success)_var(--kit-status-tint),transparent)] text-kit-success' : 'bg-kit-surface-3 text-kit-foreground',
        )}
        role={done ? 'img' : undefined}
        aria-label={done ? t('webuiSettings.done') : undefined}
      >
        {done ? <Check className="size-kit-icon-size-sm" aria-hidden /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 pt-0.5">
        <p className={cn('m-0 text-kit-ui font-semibold', done ? 'text-kit-muted-foreground' : 'text-kit-foreground')}>{title}</p>
        {children}
      </div>
    </li>
  );
}

function Note({ children }: { children: ReactNode }): ReactElement {
  return <p className="m-0 text-kit-small text-kit-muted-foreground">{children}</p>;
}

/**
 * The host's OS, named the way its user names it. Read off `process.platform`
 * OF THE DAEMON: the phone reading this page is almost never the machine that
 * has to install tailscale, and naming the browser's OS here would send the
 * user to install it on the wrong device.
 */
function osLabel(platform: string): string {
  if (platform === 'darwin') return 'macOS';
  if (platform === 'win32') return 'Windows';
  if (platform === 'linux') return 'Linux';
  return platform;
}
