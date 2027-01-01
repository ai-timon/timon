/** The phones that reach this computer, whichever way: what each may do, and the way to take it out. */
import { createElement, type ReactElement } from 'react';
import { type PairedDevice, revokeDevice, toast } from '@timon/system';
import { Button, confirmAction, formatDateTime } from '@timon/ui';
import { call, CallError, isPairing, type DirectPhone, type Phone, type State } from './api.js';
import { ACTION, type Act, CARD, HINT, SwitchRow } from './parts.js';
import { t } from './strings.js';

/** What the app's network client says of itself, on iPhone and on Android; a paired computer says something else. */
const PHONE_CLIENT = /CFNetwork|okhttp|Dalvik/i;

/** A phone paired over Tailscale is a device of its account: found in that list, less those of the relay. */
export function tailscalePhones(devices: readonly PairedDevice[], phones: readonly Phone[]): PairedDevice[] {
  const relayed = new Set(phones.map((phone) => phone.device));
  return devices.filter((device) => device.status === 'active' && !relayed.has(device.id) && PHONE_CLIENT.test(device.user_agent ?? ''));
}

async function revoke(id: string): Promise<void> {
  const result = await revokeDevice(id);
  // Already gone is what was asked.
  if (!result.ok && result.status !== 404) throw new CallError(result.error ?? `http_${result.status}`);
}

/** Its access to Timon first: if the rest fails, the phone can no longer do anything. */
export async function removePhone(phone: Phone): Promise<void> {
  if (phone.device) await revoke(phone.device);
  await call('DELETE', `/phones/${encodeURIComponent(phone.id)}`);
}

/** Over Tailscale the phone is a device and nothing more, except for its notifications. */
async function removeDevice(device: PairedDevice): Promise<void> {
  await revoke(device.id);
  await call('POST', '/phones/silence', { device: device.id, account: device.user_id });
}

/** What a phone paired through a relay can do now, in words. */
function relayDetail(phone: Phone, state: State, revoked: boolean): string {
  if (revoked) return t('mobileApp.phones.revoked');
  if (phone.elsewhere) return t('mobileApp.phones.otherRelay');
  return phone.confirmed ? t('mobileApp.phones.relay', { date: when(phone.created) }) : t('mobileApp.phones.waiting');
}

const when = (ms: number): string => formatDateTime(ms, { dateStyle: 'medium', timeStyle: 'short' });

function confirmDisconnect(name: string): Promise<boolean> {
  return confirmAction({
    title: t('mobileApp.phones.disconnectTitle', { name }), description: t('mobileApp.phones.disconnectEffects'),
    confirmLabel: t('mobileApp.phones.disconnect'), cancelLabel: t('mobileApp.cancel'), destructive: true,
  });
}

function Row({ name, badge, detail, busy, onDisconnect, terminal }: {
  name: string; badge?: string | undefined; detail: string; busy: boolean; onDisconnect?: () => void;
  terminal?: { on: boolean; hint: string; onChange: (on: boolean) => void } | undefined;
}): ReactElement {
  return (
    <li className={`${CARD} space-y-2.5`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[13px] font-medium">{name}</span>
            {badge && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">{badge}</span>}
          </p>
          <p className="text-[11.5px] tabular-nums text-muted-foreground">{detail}</p>
        </div>
        {onDisconnect && (
          <Button type="button" size="sm" variant="ghost" className={`${ACTION} shrink-0 text-destructive`} disabled={busy} onClick={onDisconnect}>{t('mobileApp.phones.disconnect')}</Button>
        )}
      </div>
      {terminal && (
        <SwitchRow title={t('mobileApp.phones.terminal')} label={t('mobileApp.phones.terminalFor', { name })} hint={terminal.hint} checked={terminal.on} disabled={busy} onChange={terminal.onChange} />
      )}
    </li>
  );
}

export function Phones({ state, devices, overTailscale, account, busy, act }: {
  state: State; devices: readonly PairedDevice[]; overTailscale: readonly PairedDevice[]; account: string | undefined; busy: boolean; act: Act;
}): ReactElement | null {
  if (!state.phones.length && !state.directPhones.length && !overTailscale.length) {
    return isPairing(state.pairing) ? null : <p className={HINT}>{t('mobileApp.phones.empty')}</p>;
  }

  const setTerminal = async (path: string, name: string, on: boolean, warning: string): Promise<void> => {
    if (on && !await confirmAction({
      title: t('mobileApp.phones.terminalTitle', { name }), description: warning,
      confirmLabel: t('mobileApp.phones.allow'), cancelLabel: t('mobileApp.cancel'), destructive: true,
    })) return;
    // portability: the URL of a route
    await act(() => call('POST', `${path}/terminal`, { on }));
  };
  const disconnect = async (name: string, run: () => Promise<void>): Promise<void> => {
    if (!await confirmDisconnect(name)) return;
    await act(async () => { await run(); toast.success(t('mobileApp.phones.disconnected', { name })); });
  };
  // Taken out in Devices: the relay side learns it only when that phone calls again.
  const revoked = new Set(devices.filter((device) => device.status !== 'active').map((device) => device.id));
  const directName = (phone: DirectPhone): string => phone.model ?? phone.name ?? t('mobileApp.phones.unnamed');

  return (
    <ul className="space-y-2">
      {state.phones.map((phone) => (
        <Row key={phone.id} name={phone.name} busy={busy} badge={phone.mine ? undefined : t('mobileApp.phones.otherAccount')}
          detail={relayDetail(phone, state, revoked.has(phone.device))}
          onDisconnect={() => void disconnect(phone.name, () => removePhone(phone))}
          terminal={phone.confirmed && phone.mine && !phone.elsewhere && !revoked.has(phone.device) ? {
            on: phone.terminal, hint: t(phone.terminal ? 'mobileApp.phones.terminalOn' : 'mobileApp.phones.terminalOff'),
            onChange: (on) => void setTerminal(`/phones/${encodeURIComponent(phone.id)}`, phone.name, on, t('mobileApp.phones.terminalWarning')),
          } : undefined} />
      ))}
      {overTailscale.map((device) => (
        <Row key={device.id} name={device.name} busy={busy} badge={account && device.user_id !== account ? t('mobileApp.phones.otherAccount') : undefined} detail={t('mobileApp.phones.tailscale', { date: when(device.last_seen_at) })}
          onDisconnect={() => void disconnect(device.name, () => removeDevice(device))} />
      ))}
      {state.directPhones.map((phone) => (
        <Row key={phone.id} name={directName(phone)} busy={busy} badge={phone.code ? t('mobileApp.phones.number', { code: phone.code }) : undefined}
          detail={phone.seen > 0 ? t('mobileApp.phones.direct', { date: when(phone.seen) }) : t('mobileApp.phones.directAway')}
          terminal={phone.code ? {
            on: phone.terminal === true, hint: t(phone.terminal ? 'mobileApp.phones.terminalOn' : 'mobileApp.phones.directHint'),
            onChange: (on) => void setTerminal(`/direct-phones/${encodeURIComponent(phone.id)}`, directName(phone), on,
              `${t('mobileApp.phones.directCheck', { code: phone.code ?? '', name: directName(phone) })} ${t('mobileApp.phones.terminalWarning')}`),
          } : undefined} />
      ))}
      {state.directPhones.length > 0 && <li className={HINT}>{t('mobileApp.phones.directLeave')}</li>}
    </ul>
  );
}
