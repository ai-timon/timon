'use client';

/**
 * Settings › Devices & network › Devices: authorize a device with a one-time
 * pairing code, then see, rename and revoke the devices paired with the
 * signed-in account (multi-machine P2b). Core, not a Machines plugin pane: a
 * remote daemon must be able to authorize a device without that plugin.
 *
 * The other half of a pairing — entering a code another machine showed — is
 * the Machines plugin's (Settings → Devices & network → Machines). This page points to
 * it, or says why it is not there, through the core: the add-form request
 * (`lib/machines/add-request.ts`) and the local module state, never the plugin.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactElement } from 'react';
import Link from 'next/link';
import { Copy, MoreHorizontal, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { CommandToRun } from '@/components/command-to-run';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { Menu } from '@/components/kit/overlays/menu';
import { InlineConfirm } from '@/components/kit/settings/inline-confirm';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { useMe } from '@/hooks/use-me';
import { actingUser } from '@/lib/auth';
import { BRAND } from '@/lib/brand';
import { useCapabilities } from '@/lib/capabilities';
import { copyToClipboard } from '@/lib/clipboard';
import {
  cleanDeviceName, deviceErrorKind, DEVICE_NAME_MAX, formatCountdown, issuePairingCode, listDevices,
  makeMachineReachable, renameDevice, revokeDevice, secondsLeft, sortDevices,
  type DeviceFailure, type PairedDevice, type PairingCode, type ReachableFailure,
} from '@/lib/devices';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/intl';
import { requestAddMachine } from '@/lib/machines/add-request';
import { MACHINES_PLUGIN, machinesSettingsPath } from '@/lib/machines/fleet';
import { LOCAL_MACHINE_ID } from '@/lib/machines/machine-id';
import { activeMachineId } from '@/lib/machines/machine-storage';
import { pluginHref } from '@/lib/plugins-routes';
import { machinesModuleHere, type MachinesHere } from '@/lib/machines/module-here';
import { useSettingsNavigation } from '@/lib/settings-navigation';
import { TAILSCALE_HTTPS_CONSOLE } from '@/lib/tailscale-setup';
import { pairingAddress } from '@/lib/webui-access';
import { PANE_LINK, PaneFailure, RowStatus, SettingsSubpageView } from './settings-pane';
import { TailscaleOperatorStep, TailscaleSetupFlow } from './tailscale-setup';

/** While a code is on screen, the list is re-read this often to catch the device that redeems it. */
const REDEEM_POLL_MS = 3000;

function errorMessage(failure: DeviceFailure): string {
  return t(`devicesSettings.errors.${deviceErrorKind(failure)}`);
}

function formatDate(ms: number): string {
  return formatDateTime(ms, { dateStyle: 'medium', timeStyle: 'short' });
}

const DEVICE_STATE: Readonly<Record<PairedDevice['status'], Status>> = { active: 'done', expired: 'idle', revoked: 'blocked' };

/** Where the address to type next to the code is explained, when this machine cannot tell it. */
const PAIRING_DOCS_URL = `https://docs.${BRAND.domain}/usage/machines#add-a-machine`;

/** `undefined` while asked, `null` when this machine cannot tell (no tailnet handler, not an administrator). */
function usePairingAddress(): string | null | undefined {
  const [address, setAddress] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    // Once per card, never with the redeem poll: the daemon runs `tailscale` to answer.
    void fetch('/api/ui/webui-access', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() as Promise<unknown> : null))
      .catch(() => null)
      .then((report) => { if (live) setAddress(pairingAddress(report)); });
    return () => { live = false; };
  }, []);
  return address;
}

/** What went wrong, what to run by hand on this machine, and where. */
function ReachableFailureNote({ failure }: { failure: ReachableFailure }): ReactElement {
  return (
    <PaneFailure>
      <p>{t(`devicesSettings.reachable.errors.${failure.reason}`)}</p>
      {failure.detail && <p className="break-all text-kit-muted-foreground">{failure.detail}</p>}
      {failure.reason === 'serve_disabled' && (
        <>
          <p className="text-kit-muted-foreground">{t('devicesSettings.reachable.enableHint')}</p>
          {/* tailscale's own link when it printed one, the console page that holds the switch otherwise */}
          <a href={failure.enableUrl ?? TAILSCALE_HTTPS_CONSOLE} target="_blank" rel="noopener noreferrer" className={PANE_LINK}>
            {t('devicesSettings.reachable.enable')}
          </a>
        </>
      )}
      {failure.command && (
        <CommandToRun command={failure.command}
          label={t(failure.platform === 'win32' ? 'devicesSettings.reachable.runHintWindows' : 'devicesSettings.reachable.runHint')} />
      )}
    </PaneFailure>
  );
}

/**
 * No address: offer to publish the daemon on the tailnet. Only to a
 * superadmin sitting at this machine — the daemon refuses anyone else, and a
 * button that can only fail is noise. Also opened from the MCP page, where
 * the same address lets an outside AI app reach Timon (`plugins-client/mcp-remote-access`).
 */
export function MakeReachable({ onAddress }: { onAddress: (address: string) => void }): ReactElement {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReachableFailure | null>(null);
  // Publishing again on its own happens once: a second "not connected" after
  // Tailscale said it runs waits for a click instead of looping.
  const [autoUsed, setAutoUsed] = useState(false);
  const run = useCallback(async () => {
    setBusy(true);
    setFailure(null);
    const outcome = await makeMachineReachable();
    setBusy(false);
    if (!outcome.ok) { setFailure(outcome); return; }
    toast.success(t('devicesSettings.reachable.done'));
    onAddress(outcome.address);
  }, [onAddress]);
  const continueAfterSetup = useCallback(() => {
    setAutoUsed(true);
    void run();
  }, [run]);
  const needsSetup = failure !== null && (failure.reason === 'not_installed' || failure.reason === 'not_connected');
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="m-0 text-kit-small text-kit-muted-foreground">{t('devicesSettings.reachable.lead')}</p>
      {!needsSetup && (
        <Button size="sm" disabled={busy} onClick={() => void run()}>
          {busy ? t('devicesSettings.reachable.busy') : t(failure ? 'devicesSettings.reachable.retry' : 'devicesSettings.reachable.action')}
        </Button>
      )}
      {needsSetup && <TailscaleSetupFlow autoContinue={!autoUsed} onReady={continueAfterSetup} />}
      {failure && !needsSetup && <ReachableFailureNote failure={failure} />}
      {failure?.reason === 'permission' && failure.platform === 'linux' && <TailscaleOperatorStep onDone={continueAfterSetup} />}
    </div>
  );
}

/** The code, and what the person at the other computer needs beside it. */
function PairingCodePage({ code, onRenew, onDismiss, busy, canPublish }: {
  code: PairingCode;
  onRenew: () => void;
  onDismiss: () => void;
  busy: boolean;
  /** A superadmin on this very machine: the one person the daemon lets publish itself. */
  canPublish: boolean;
}): ReactElement {
  const [now, setNow] = useState(() => Date.now());
  const left = secondsLeft(code.expiresAt, now);
  useEffect(() => {
    if (left === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [left]);

  const known = usePairingAddress();
  // Taken from the publish answer: no second `tailscale` round trip to learn what it just said.
  const [published, setPublished] = useState<string | null>(null);
  const address = published ?? known;

  const copy = async () => {
    if (await copyToClipboard(code.code)) toast.success(t('devicesSettings.copied'));
  };
  const copyAddress = async () => {
    if (address && await copyToClipboard(address)) toast.success(t('devicesSettings.addressCopied'));
  };

  return (
    <SettingsSubpageView title={t('devicesSettings.codeTitle')} parent={t('devicesSettings.listTitle')} onBack={onDismiss}>
      <div aria-live="polite" className="flex flex-col items-center gap-2 rounded-kit-card bg-kit-surface-1 px-4 py-7 text-center">
        {left > 0 ? (
          <>
            {/* Read aloud or retyped by a person: the product font, tracked out, with stable digits. */}
            <p className="m-0 select-all text-2xl font-semibold tracking-[0.15em] tabular-nums text-kit-foreground [overflow-wrap:anywhere]">{code.code}</p>
            <p className="m-0 text-kit-small tabular-nums text-kit-muted-foreground">
              {t('devicesSettings.expiresIn', { time: formatCountdown(left) })}
            </p>
            <Button size="sm" className="mt-2" icon={<Copy />} onClick={() => void copy()}>{t('devicesSettings.copy')}</Button>
          </>
        ) : (
          <>
            <p className="m-0 text-kit-ui text-kit-muted-foreground">{t('devicesSettings.expired')}</p>
            <Button size="sm" variant="primary" className="mt-2" disabled={busy} onClick={onRenew}>{t('devicesSettings.newCode')}</Button>
          </>
        )}
      </div>
      {left > 0 && (
        <>
          <p className="m-0 px-1 text-kit-ui text-kit-foreground-2">{t('devicesSettings.codeHint', { path: machinesSettingsPath() })}</p>
          {address !== undefined && (
            <SettingsSection>
              <SettingsRow
                variant="action"
                title={t('devicesSettings.addressLabel')}
                description={address
                  ? <span className="select-all break-all">{address}</span>
                  : <>
                    {t('devicesSettings.addressUnknown')}{' '}
                    <a href={PAIRING_DOCS_URL} target="_blank" rel="noopener noreferrer" className={PANE_LINK}>{t('devicesSettings.addressDocs')}</a>
                  </>}
                control={address ? () => (
                  <IconButton size="sm" icon={<Copy />} className="text-kit-muted-foreground" aria-label={t('devicesSettings.copyAddress')} onClick={() => void copyAddress()} />
                ) : undefined}
              />
              {address === null && canPublish && <div className="px-4 py-3"><MakeReachable onAddress={setPublished} /></div>}
            </SettingsSection>
          )}
          <p className="m-0 px-1 text-kit-small text-kit-muted-foreground">{t('devicesSettings.description')}</p>
        </>
      )}
    </SettingsSubpageView>
  );
}

/** Its page in the plugins' catalogue, where it is switched on. */
const MACHINES_CARD_HREF = pluginHref(MACHINES_PLUGIN);

function machinesOffCause(here: Extract<MachinesHere, { on: false }>): string {
  if (here.cause === 'licence') return t('devicesSettings.enterCodeOff.licence');
  if (here.cause === 'off' || here.reason === null) return t('devicesSettings.enterCodeOff.off');
  return t('devicesSettings.enterCodeOff.other', { reason: here.reason });
}

/** Why a code cannot be entered on this computer, and where to change that. */
function EnterCodeHelp({ here, onClose }: { here: Extract<MachinesHere, { on: false }>; onClose: () => void }): ReactElement {
  return (
    <div role="status" className="flex flex-col gap-2 rounded-kit-item bg-kit-surface-2 px-3 py-2.5 text-kit-small text-kit-foreground-2">
      <p className="m-0">{machinesOffCause(here)}</p>
      <p className="m-0 text-kit-muted-foreground">{t('devicesSettings.enterCodeOff.lead', { path: machinesSettingsPath() })}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={MACHINES_CARD_HREF} className={PANE_LINK}>{t('devicesSettings.enterCodeOff.open')}</Link>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('devicesSettings.dismiss')}</Button>
      </div>
    </div>
  );
}

function RenameForm({ device, onDone }: { device: PairedDevice; onDone: (renamed: PairedDevice | null) => void }): ReactElement {
  const [name, setName] = useState(device.name);
  const [busy, setBusy] = useState(false);
  const clean = cleanDeviceName(name);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (clean === null) return;
    if (clean === device.name) { onDone(null); return; }
    setBusy(true);
    const result = await renameDevice(device.id, clean);
    setBusy(false);
    if (!result.ok) { toast.error(errorMessage(result)); return; }
    toast.success(t('devicesSettings.renamed'));
    onDone(result.value);
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-wrap items-center justify-end gap-2 px-2 pb-1">
      <div className="min-w-48 flex-1">
        <Input
          size="sm"
          aria-label={t('devicesSettings.renameLabel')}
          value={name}
          maxLength={DEVICE_NAME_MAX}
          autoFocus
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onDone(null); } }}
        />
      </div>
      <Button size="sm" variant="ghost" onClick={() => onDone(null)}>{t('devicesSettings.cancel')}</Button>
      <Button type="submit" size="sm" variant="primary" loading={busy} disabled={clean === null}>{t('devicesSettings.save')}</Button>
    </form>
  );
}

function DeviceRow({ device, ownerId, onChanged }: {
  device: PairedDevice;
  ownerId: string | null;
  onChanged: (device: PairedDevice) => void;
}): ReactElement {
  const [mode, setMode] = useState<'view' | 'rename' | 'confirm'>('view');
  const [busy, setBusy] = useState(false);

  const revoke = async () => {
    setBusy(true);
    const result = await revokeDevice(device.id);
    setBusy(false);
    setMode('view');
    if (!result.ok) { toast.error(errorMessage(result)); return; }
    toast.success(t('devicesSettings.revoked'));
    onChanged({ ...result.value, current: device.current });
  };

  const live = device.status !== 'revoked';
  const state = [
    t(`devicesSettings.status.${device.status}`),
    device.current && t('devicesSettings.current'),
    ownerId !== null && device.user_id !== ownerId && t('devicesSettings.otherAccount'),
  ].filter(Boolean).join(' · ');
  return (
    <SettingsRow
      variant="action"
      data-device={device.id}
      title={device.name}
      description={<>
        <RowStatus state={DEVICE_STATE[device.status]}>{state}</RowStatus>
        <span className="block tabular-nums">
          {t('devicesSettings.lastSeen', { date: formatDate(device.last_seen_at) })}
          {device.last_ip && (
            <> · <span title={t('devicesSettings.lastIpHint')}>{t('devicesSettings.lastIp', { ip: device.last_ip })}</span></>
          )}
        </span>
        <span className="block tabular-nums">{t('devicesSettings.pairedOn', { date: formatDate(device.created_at) })}</span>
      </>}
      aside={live && mode === 'view' ? (
        <Menu title={device.name} groups={[{ items: [{ label: t('devicesSettings.revokeAction'), danger: true, onSelect: () => setMode('confirm') }] }]}
          trigger={<IconButton size="sm" icon={<MoreHorizontal />} className="text-kit-muted-foreground" aria-label={t('providerPage.more')} />} />
      ) : undefined}
      control={live && mode === 'view'
        ? () => <Button size="sm" onClick={() => setMode('rename')}>{t('devicesSettings.rename')}</Button>
        : undefined}
      below={mode === 'rename' ? (
        <RenameForm device={device} onDone={(renamed) => { setMode('view'); if (renamed) onChanged({ ...renamed, current: device.current }); }} />
      ) : mode === 'confirm' ? (
        <InlineConfirm
          message={t(device.current ? 'devicesSettings.revokeConfirmCurrent' : 'devicesSettings.revokeConfirm', { name: device.name })}
          confirmLabel={t('devicesSettings.revokeAction')}
          busy={busy}
          onConfirm={() => void revoke()}
          onCancel={() => setMode('view')}
        />
      ) : undefined}
    />
  );
}

export function DevicesSettings(): ReactElement {
  const me = useMe();
  const caps = useCapabilities();
  const settings = useSettingsNavigation();
  // Read after mount: the server renders without the attribute's say.
  const [remote, setRemote] = useState(false);
  useEffect(() => { setRemote(activeMachineId() !== LOCAL_MACHINE_ID); }, []);
  const machines = machinesModuleHere(caps, remote);
  const [explainEntry, setExplainEntry] = useState(false);
  const [devices, setDevices] = useState<PairedDevice[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [code, setCode] = useState<PairingCode | null>(null);
  const [issuing, setIssuing] = useState(false);
  const known = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const result = await listDevices();
    if (!result.ok) { setLoadFailed(true); return null; }
    setLoadFailed(false);
    setDevices(result.value);
    return result.value;
  }, []);
  useEffect(() => { void load(); }, [load]);

  const issue = async () => {
    setIssuing(true);
    const result = await issuePairingCode();
    setIssuing(false);
    if (!result.ok) { toast.error(errorMessage(result)); return; }
    // Only a list actually loaded is a baseline: taken from a failed or pending
    // load it would be empty, and every existing device would pass for the one
    // that redeemed the code — closing it before anyone used it.
    known.current = devices === null ? null : new Set(devices.map((device) => device.id));
    setCode(result.value);
  };

  // A device that redeems the code shows up in the list; the code is spent, so it goes.
  const live = code !== null && code.expiresAt > Date.now();
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      void load().then((rows) => {
        if (!rows) return;
        // No baseline yet: this first list that loads becomes it.
        if (!known.current) { known.current = new Set(rows.map((device) => device.id)); return; }
        if (rows.some((device) => !known.current!.has(device.id))) setCode(null);
      });
    }, REDEEM_POLL_MS);
    return () => clearInterval(timer);
  }, [live, load]);

  const replace = useCallback((changed: PairedDevice) => {
    setDevices((rows) => rows?.map((row) => (row.id === changed.id ? changed : row)) ?? rows);
  }, []);

  const enterCode = () => {
    if (machines === null) return;
    if (!machines.on) { setExplainEntry(true); return; }
    requestAddMachine();
    settings.select({ category: 'network', tab: 'machines' });
  };

  const ordered = devices ? sortDevices(devices) : [];
  if (code) {
    return (
      <PairingCodePage
        code={code}
        busy={issuing}
        canPublish={!remote && me?.user?.is_superadmin === true}
        onRenew={() => void issue()}
        onDismiss={() => setCode(null)}
      />
    );
  }
  return (
    <>
      <SettingsSection
        title={t('devicesSettings.listTitle')}
        actions={<Button size="sm" icon={<Plus />} disabled={issuing} onClick={() => void issue()}>{t('devicesSettings.authorize')}</Button>}
      >
        {ordered.map((device) => <DeviceRow key={device.id} device={device} ownerId={actingUser(me)?.id ?? null} onChanged={replace} />)}
        {loadFailed && <p role="alert" className="m-0 px-4 py-3 text-kit-ui text-kit-destructive">{t('devicesSettings.loadError')}</p>}
        {devices !== null && ordered.length === 0 && (
          <p className="m-0 px-4 py-3 text-kit-ui text-kit-muted-foreground">
            {t('devicesSettings.empty')}
            <span className="block text-kit-small">{t('devicesSettings.description')}</span>
          </p>
        )}
        {devices === null && !loadFailed && <p aria-busy="true" className="m-0 px-4 py-3 text-kit-ui text-kit-muted-foreground">{t('common.loading')}</p>}
      </SettingsSection>
      <SettingsSection>
        <SettingsRow
          variant="link"
          title={t('devicesSettings.enterCode')}
          disabled={machines === null}
          onOpen={enterCode}
          below={explainEntry && machines !== null && !machines.on && <EnterCodeHelp here={machines} onClose={() => setExplainEntry(false)} />}
        />
      </SettingsSection>
    </>
  );
}
