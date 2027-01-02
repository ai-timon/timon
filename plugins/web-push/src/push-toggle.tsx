import { createElement, useCallback, useEffect, useState } from 'react';
import { MoreHorizontal, Send } from 'lucide-react';
import { SettingsSection } from '@timon/system';
import { apiErrorMessage, KitIconButton, KitMenu, KitSettingsRow, KitSwitch } from '@timon/ui';
import { t } from './strings.js';

/**
 * Web Push opt-in, per DEVICE.
 *
 * The browser refuses to create a subscription without a user gesture: there
 * is no subscribing silently on load, hence this explicit switch. The state
 * shown is THIS device's (the subscription lives in the local browser), not a
 * global setting: the same account on two phones = two subscriptions.
 */

/** The VAPID public key arrives as base64url; `subscribe()` wants bytes.
 *  Return the ArrayBuffer rather than the view: `applicationServerKey` only
 *  accepts a BufferSource backed by an ArrayBuffer (never a SharedArrayBuffer). */
function urlBase64ToBytes(base64: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return buffer;
}

/** A readable label to tell devices apart in the subscriptions table. */
function deviceLabel(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'other';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
    ? 'Opera'
    : /Brave/i.test(ua)
    ? 'Brave'
    : /Chrome\//.test(ua)
    ? 'Chrome'
    : /Firefox\//.test(ua)
    ? 'Firefox'
    : /Safari\//.test(ua)
    ? 'Safari'
    : 'browser';
  return `${os} · ${browser}`;
}

type State = 'loading' | 'unsupported' | 'disabled' | 'off' | 'on' | 'denied';

/** Why this device cannot be subscribed from here. */
const OBSTACLE: Partial<Record<State, string>> = { unsupported: 'unsupported', disabled: 'disabled', denied: 'denied' };

export function PushToggle() {
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      // Insecure context (http:// outside localhost) or a browser without push:
      // the API is not even exposed, no point offering a switch that will fail.
      setState('unsupported');
      return;
    }
    try {
      const r = await fetch('/api/ui/push/config', { cache: 'no-store' });
      const j = (await r.json()) as { enabled?: boolean; public_key?: string | null };
      if (!j.enabled || !j.public_key) {
        setState('disabled');
        return;
      }
      setPublicKey(j.public_key);
      if (Notification.permission === 'denied') {
        setState('denied');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? 'on' : 'off');
    } catch {
      setState('disabled');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enable = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToBytes(publicKey),
        }));
      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      const res = await fetch('/api/ui/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          device_label: deviceLabel(),
        }),
      });
      if (!res.ok) {
        // The browser subscription exists but the server does not know it: undo
        // it, or the UI would show "enabled" for a dead channel.
        await sub.unsubscribe().catch(() => {});
        setMessage(t('serverRefused'));
        setState('off');
        return;
      }
      setState('on');
      setMessage(t('enabled'));
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }, [publicKey]);

  const disable = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/ui/push/unsubscribe', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
      setState('off');
      setMessage(t('disabledHere'));
    } finally {
      setBusy(false);
    }
  }, []);

  const sendTest = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await fetch('/api/ui/push/test', { method: 'POST', cache: 'no-store' });
      const j = (await r.json()) as { devices?: number; error?: string };
      setMessage(r.ok ? t('sent', { count: j.devices ?? 0 }) : (apiErrorMessage(j, t('failed'))));
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  const obstacle = OBSTACLE[state];
  const ready = state === 'on' || state === 'off';
  return (
    <SettingsSection title={t('title')} scope={t('scope')}>
      <KitSettingsRow
        variant="switch"
        title={t('receive')}
        description={<span role="status">{message ?? t(obstacle ?? 'receiveHint')}</span>}
        disabled={obstacle !== undefined}
        aside={state === 'on' && (
          <KitMenu title={t('more')} groups={[{ items: [{ label: t('test'), icon: <Send />, onSelect: () => { void sendTest(); } }] }]}
            trigger={<KitIconButton size="sm" icon={<MoreHorizontal />} aria-label={t('more')} disabled={busy} className="text-kit-muted-foreground" />} />
        )}
        control={(p) => (
          <KitSwitch {...p} disabled={p.disabled || busy || !ready} checked={state === 'on'}
            onCheckedChange={(on: boolean) => { void (on ? enable() : disable()); }} />
        )}
      />
    </SettingsSection>
  );
}
