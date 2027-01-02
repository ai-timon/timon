/**
 * Settings → Devices & network → Mobile app: the switch, the connection, the
 * phones, their notifications and the plugins they show. Everything about the
 * phones of this computer is here; a phone reached over Tailscale is also a
 * device like another, in Devices.
 */
import { createElement, useCallback, useEffect, useState, type ReactElement } from 'react';
import { actingUser, listDevices, type PairedDevice, TonePill, useMe } from '@timon/system';
import { Button, confirmAction } from '@timon/ui';
import { call, codeOf, every, isPairing, type State } from './api.js';
import { ConnectPhone, tailnetAddress } from './connect-phone.js';
import { ConnectionChoice } from './connection-choice.js';
import { Notifications } from './notifications.js';
import { ACTION, CARD, HINT, Notice, Section, SwitchRow, useAct } from './parts.js';
import { PhonePlugins } from './phone-plugins.js';
import { Phones, tailscalePhones } from './phones.js';
import { PASSING, RelayProblem } from './relay-problem.js';
import { explain, t } from './strings.js';

const POLL_MS = 1500;
const DEVICES_POLL_MS = 5000;

type Tone = 'ready' | 'action' | 'blocked' | 'off';

/** `address`: where phones reach this computer over Tailscale; null when nowhere, undefined while unknown. */
function status(state: State, address: string | null | undefined): { tone: Tone; label: string } {
  if (!state.on) return { tone: 'off', label: t('mobileApp.status.off') };
  if (state.via === 'tailscale') {
    if (address === null) return { tone: 'action', label: t('mobileApp.status.unpublished') };
    return { tone: address ? 'ready' : 'off', label: t('mobileApp.status.tailscale') };
  }
  if (state.pending && state.relay.problem) return { tone: 'blocked', label: t('mobileApp.status.stopped') };
  if (state.pending) return { tone: 'action', label: t('mobileApp.status.waiting') };
  if (!state.origin) return { tone: 'action', label: t('mobileApp.status.setup') };
  if (state.relay.connected) return { tone: 'ready', label: t('mobileApp.status.connected') };
  if (state.relay.problem && !PASSING.has(state.relay.problem)) return { tone: 'blocked', label: t('mobileApp.status.stopped') };
  return { tone: 'action', label: t('mobileApp.status.connecting') };
}

export function MobileAppSettings(): ReactElement {
  const [state, setState] = useState<State | null>(null);
  // Null until a list really loaded: an empty one would make every phone look new.
  const [devices, setDevices] = useState<PairedDevice[] | null>(null);
  const [address, setAddress] = useState<string | null | undefined>(undefined);
  const account = actingUser(useMe())?.id;
  const [failure, setFailure] = useState<string | null>(null);

  const loadDevices = useCallback(async () => {
    const result = await listDevices().catch(() => null);
    if (result?.ok) setDevices(result.value);
  }, []);
  const load = useCallback(async () => {
    try { setState(await call<State>('GET', '/state')); setFailure(null); } catch (error) { setFailure(codeOf(error)); }
  }, []);
  const refresh = useCallback(async () => { await Promise.all([load(), loadDevices()]); }, [load, loadDevices]);
  const { busy, act } = useAct(refresh);
  useEffect(() => every(POLL_MS, () => void load()), [load]);
  useEffect(() => every(DEVICES_POLL_MS, () => void loadDevices()), [loadDevices]);

  const overTailnet = state?.on === true && state.via === 'tailscale';
  useEffect(() => {
    if (!overTailnet) return;
    let live = true;
    // Once, never with the poll: the daemon runs `tailscale` to answer.
    void tailnetAddress().catch(() => undefined).then((found) => { if (live) setAddress(found); });
    return () => { live = false; };
  }, [overTailnet]);

  if (!state) {
    return failure === null
      ? <p role="status" className={HINT}>{t('mobileApp.loading')}</p>
      : (
        <Notice tone="blocked">
          <p>{explain(failure)}</p>
          <Button type="button" size="sm" variant="outline" className={ACTION} onClick={() => void refresh()}>{t('mobileApp.retry')}</Button>
        </Notice>
      );
  }

  const overTailscale = tailscalePhones(devices ?? [], state.phones);
  const names = new Map([...(devices ?? []).map((device) => [device.id, device.name] as const), ...state.phones.map((phone) => [phone.device, phone.name] as const)]);
  const direct = overTailscale.length + state.directPhones.length;
  const { tone, label } = status(state, address);
  // A list that did not load may hold phones: the warning is then given all the same.
  const mayBeDirect = direct > 0 || devices === null;
  const toggle = async (on: boolean): Promise<void> => {
    if (!on && (state.phones.length > 0 || mayBeDirect)) {
      const yes = await confirmAction({
        title: t('mobileApp.off.title'), confirmLabel: t('mobileApp.off.confirm'), cancelLabel: t('mobileApp.cancel'),
        description: [state.phones.length ? t('mobileApp.off.relay') : '', mayBeDirect ? t('mobileApp.off.direct') : '', t('mobileApp.off.silent')].filter(Boolean).join(' '),
      });
      if (!yes) return;
    }
    await act(() => call('POST', '/connection', { on }));
  };
  const usable = state.on && (state.via === 'tailscale' || state.relay.connected);
  const known = state.phones.length + direct > 0;

  return (
    <div data-mobile-app className="max-w-3xl space-y-6">
      <div className={`${CARD} space-y-2`}>
        <SwitchRow title={t('mobileApp.switch')} hint={t('mobileApp.lead')} checked={state.on} disabled={busy || !state.administers} onChange={(on) => void toggle(on)} />
        <TonePill tone={tone} data-mobile-app-status={tone}>{label}</TonePill>
        {!state.administers && <p className={HINT}>{t('mobileApp.administrator')}</p>}
        {!state.on && !known && <p className={HINT}>{t('mobileApp.warning')}</p>}
      </div>
      {failure !== null && <Notice tone="action"><p>{explain(failure)}</p></Notice>}
      {state.via !== 'tailscale' && <RelayProblem state={state} busy={busy} act={act} />}
      {state.on && <ConnectionChoice state={state} busy={busy} act={act} />}
      {(state.on || known) && (
        <Section title={t('mobileApp.phones.title')} hint={t('mobileApp.warning')}>
          {devices === null && !known
            ? <p role="status" className={HINT}>{t('mobileApp.loading')}</p>
            : <Phones state={state} devices={devices ?? []} overTailscale={overTailscale} account={account} busy={busy} act={act} />}
          {(usable || isPairing(state.pairing)) && (
            <ConnectPhone state={state} own={devices && overTailscale.filter((device) => device.user_id === account)} onAddress={setAddress} busy={busy} act={act} />
          )}
        </Section>
      )}
      {(state.on || known) && <Notifications on={state.on} administers={state.administers} names={names} />}
      {(state.on || known) && <PhonePlugins />}
    </div>
  );
}
