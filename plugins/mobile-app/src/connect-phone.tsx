/**
 * One more phone. Through a relay: a QR code, then the six digits the phone
 * shows, typed here. Over Tailscale: a QR code alone, which holds the daemon's
 * own address and a one-time device code.
 */
import { createElement, Fragment, useEffect, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { issuePairingCode, MakeReachable, pairingAddress, type PairedDevice, type PairingCode } from '@timon/system';
import { Button, formatTime } from '@timon/ui';
import { call, CallError, isPairing, type State } from './api.js';
import { ACTION, type Act, CARD, HINT, Notice, QrCard } from './parts.js';
import { explain, isExplained, t } from './strings.js';

type Props = { state: State; busy: boolean; act: Act };

async function newCode(): Promise<PairingCode> {
  const result = await issuePairingCode();
  if (!result.ok) throw new CallError(result.error ?? `http_${result.status}`);
  return result.value;
}

/** The daemon's address on the tailnet; null while it is not published there. */
export async function tailnetAddress(): Promise<string | null> {
  const response = await fetch('/api/ui/webui-access', { cache: 'no-store' });
  if (!response.ok) throw new CallError(`http_${response.status}`);
  const address = pairingAddress(await response.json());
  return address?.startsWith('https://') ? address : null;
}

function ThroughRelay({ state, busy, act }: Props): ReactElement {
  // The secret of the code lives in this page only: read again, it needs a new one.
  const [link, setLink] = useState<{ qr: string; until: number } | null>(null);
  const [digits, setDigits] = useState('');
  // The button of "Cancel" goes with its card: the focus comes to what replaces it.
  const cancelled = useRef(false);
  const { pairing } = state;
  const { step } = pairing;
  // How a pairing ended is news on the page that saw it, not each time the tab opens.
  const [seen, setSeen] = useState(false);
  const underWay = isPairing(pairing);
  useEffect(() => { if (underWay) setSeen(true); }, [underWay]);
  const ended = seen && isExplained(step);
  const name = 'name' in pairing ? pairing.name ?? '' : '';
  const left = 'left' in pairing ? pairing.left ?? 3 : 3;

  const start = (): Promise<void> => act(async () => {
    setDigits('');
    setLink(await call<{ qr: string; until: number }>('POST', '/pairing'));
  });
  const cancel = (): Promise<void> => act(async () => { cancelled.current = true; setLink(null); await call('DELETE', '/pairing'); });
  const confirm = (event: FormEvent): void => {
    event.preventDefault();
    void act(async () => {
      if (step !== 'checked') {
        const check = await call<{ ok: boolean }>('POST', '/pairing/digits', { digits });
        if (!check.ok) { setDigits(''); return; }
      }
      const { code } = await newCode();
      try {
        await call('POST', '/pairing/finish', { code });
      } catch (error) {
        // Half done, it cannot be taken up again: the next QR code starts afresh.
        await call('DELETE', '/pairing').catch(() => undefined);
        throw error;
      } finally { setLink(null); }
    });
  };

  if (step === 'redeeming') {
    return (
      <div className={`${CARD} space-y-3`}>
        <p role="status" className="text-[12.5px] font-medium">{t('mobileApp.connect.connecting', { name })}</p>
        <Button type="button" size="sm" variant="ghost" className={ACTION} disabled={busy} onClick={() => void cancel()}>{t('mobileApp.cancel')}</Button>
      </div>
    );
  }
  if (step === 'digits' || step === 'checked') {
    return (
      <form onSubmit={confirm} className={`${CARD} space-y-3`}>
        <label className="block space-y-2 text-[12.5px] font-medium">
          <span className="block">{t('mobileApp.connect.digits', { name })}</span>
          {/* Copied by a person from the phone: the product font, tracked out, stable digits. */}
          <input inputMode="numeric" autoComplete="off" autoFocus maxLength={6} value={digits}
            onChange={(event) => setDigits(event.target.value.replace(/\D/g, ''))}
            className="block h-12 w-48 rounded-md border border-border bg-field-page px-3 text-center text-2xl font-semibold tracking-[0.25em] tabular-nums" />
        </label>
        {left < 3 && <p role="alert" className="text-[12px] text-destructive">{t('mobileApp.connect.wrongDigits', { left })}</p>}
        <p className={HINT}>{t('mobileApp.connect.noDigits')}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" className={ACTION} disabled={busy || digits.length !== 6}>{t('mobileApp.connect.confirm')}</Button>
          <Button type="button" size="sm" variant="ghost" className={ACTION} disabled={busy} onClick={() => void cancel()}>{t('mobileApp.cancel')}</Button>
        </div>
      </form>
    );
  }
  // Another tab may have started over: the code of this one is then dead, and the times differ.
  if (step === 'scan' && link && 'until' in pairing && pairing.until === link.until) {
    return (
      <div className={CARD}>
        <QrCard link={link.qr} busy={busy} leave={t('mobileApp.cancel')} onLeave={() => void cancel()}>
          <p className="text-[12.5px] font-medium">{t('mobileApp.connect.scan')}</p>
          <p className={HINT}>{t('mobileApp.connect.scanHint')}</p>
        </QrCard>
      </div>
    );
  }
  return (
    <div className="space-y-2 outline-none" tabIndex={-1} ref={(box) => { if (box && cancelled.current) { cancelled.current = false; box.focus(); } }}>
      {step === 'busy' && <p role="status" className={HINT}>{t('mobileApp.connect.busy')}</p>}
      {ended && <Notice tone="action"><p>{explain(step)}</p></Notice>}
      <Button type="button" size="sm" className={ACTION} disabled={busy || step === 'busy'} onClick={() => void start()}>
        {t(underWay || ended ? 'mobileApp.connect.again' : 'mobileApp.connect.start')}
      </Button>
    </div>
  );
}

type TailscaleCode = { link: string; until: number };

/** `own`: this account's phones over Tailscale; null until they are known. */
type TailscaleProps = Props & { own: readonly PairedDevice[] | null; onAddress: (address: string) => void };

function OverTailscale({ state, own, onAddress, busy, act }: TailscaleProps): ReactElement {
  const [code, setCode] = useState<TailscaleCode | null>(null);
  const [hidden, setHidden] = useState(false);
  const [arrived, setArrived] = useState<string | null>(null);
  const [unpublished, setUnpublished] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // The phones there when the code was shown: only a list that loaded can tell which one is new.
  const known = useRef<ReadonlySet<string> | null>(null);

  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [code]);
  useEffect(() => {
    if (!code || !own) return;
    if (!known.current) { known.current = new Set(own.map((device) => device.id)); return; }
    const phone = own.find((device) => !known.current?.has(device.id));
    if (!phone) return;
    setCode(null);
    setArrived(phone.id);
  }, [code, own]);

  const show = async (address: string): Promise<void> => {
    const { code: secret, expiresAt } = await newCode();
    known.current = own && new Set(own.map((device) => device.id));
    setNow(Date.now());
    setUnpublished(false);
    setHidden(false);
    setArrived(null);
    onAddress(address);
    setCode({ link: `${new URL(address).origin}/connect#v=1&c=${encodeURIComponent(secret)}`, until: expiresAt });
  };
  const start = async (): Promise<void> => {
    // Hidden, the code is still good: the same one again, not one more.
    if (code && code.until > Date.now()) { setHidden(false); return; }
    await act(async () => {
      const address = await tailnetAddress();
      if (address) await show(address);
      else setUnpublished(true);
    });
  };

  if (code && code.until > now && !hidden) {
    return (
      <div className={CARD}>
        <QrCard link={code.link} busy={false} leave={t('mobileApp.connect.hide')} onLeave={() => setHidden(true)}>
          <p className="text-[12.5px] font-medium">{t('mobileApp.connect.scan')}</p>
          <p className={HINT}>{t('mobileApp.connect.tailscaleHint', { time: formatTime(code.until, { timeStyle: 'short' }) })}</p>
        </QrCard>
      </div>
    );
  }
  if (unpublished) {
    return (
      <div className={`${CARD} space-y-2`}>
        {state.administers
          ? <MakeReachable onAddress={(address) => void act(() => show(address))} />
          : (
            <>
              <p className={HINT}>{t('mobileApp.connect.unpublished')}</p>
              <Button type="button" size="sm" variant="outline" className={ACTION} disabled={busy} onClick={() => void start()}>{t('mobileApp.retry')}</Button>
            </>
          )}
      </div>
    );
  }
  const newcomer = own?.find((device) => device.id === arrived);
  const expired = code !== null && code.until <= now;
  return (
    <div className="space-y-2">
      {newcomer && <p role="status" className="text-[12px]">{t('mobileApp.connect.done', { name: newcomer.name })}</p>}
      {expired && <Notice tone="action"><p>{explain('expired')}</p></Notice>}
      <Button type="button" size="sm" className={ACTION} disabled={busy} autoFocus={hidden} onClick={() => void start()}>{t(expired ? 'mobileApp.connect.again' : 'mobileApp.connect.start')}</Button>
    </div>
  );
}

export function ConnectPhone({ own, onAddress, ...props }: TailscaleProps): ReactElement {
  if (!props.state.here) return <p className={HINT}>{explain('here_required')}</p>;
  return props.state.via === 'tailscale' && !isPairing(props.state.pairing)
    ? <OverTailscale {...props} own={own} onAddress={onAddress} />
    : <ThroughRelay {...props} />;
}
