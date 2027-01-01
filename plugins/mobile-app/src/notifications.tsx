/** The phones that asked for notifications, what became of the last one, and a test. */
import { createElement, useCallback, useEffect, useState, type ReactElement } from 'react';
import { Button, confirmAction, formatDateTime, formatRelativeTime } from '@timon/ui';
import { AllowHost } from './allow-host.js';
import { call, codeOf, every, type PushStatus, type Sent } from './api.js';
import { ACTION, CARD, HINT, Notice, Section } from './parts.js';
import { explain, t } from './strings.js';

const POLL_MS = 10_000;

function outcome(sent: Sent): string {
  return sent.ok
    ? t('mobileApp.notifications.accepted', { when: formatRelativeTime(sent.at) })
    : t('mobileApp.notifications.failed', { when: formatRelativeTime(sent.at), reason: explain(sent.code ?? 'push_unavailable') });
}

/** `names`: the phones by the device each signs in as. A phone signed in by address has none. */
export function Notifications({ on, administers, names }: { on: boolean; administers: boolean; names: ReadonlyMap<string, string> }): ReactElement {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tested, setTested] = useState<{ id: string; code: string | null } | null>(null);
  const load = useCallback(async () => {
    try { setStatus(await call<PushStatus>('GET', '/push/status')); setFailure(null); } catch (error) { setFailure(codeOf(error)); }
  }, []);
  useEffect(() => every(POLL_MS, () => void load()), [load]);

  const test = async (id: string): Promise<void> => {
    setBusy(true);
    setTested(null);
    try { await call('POST', '/push/test', { id }); setTested({ id, code: null }); } catch (error) { setTested({ id, code: codeOf(error) }); }
    await load();
    setBusy(false);
  };

  const remove = async (id: string): Promise<void> => {
    if (!await confirmAction({
      title: t('mobileApp.notifications.removeTitle'), description: t('mobileApp.notifications.removeEffects'),
      confirmLabel: t('mobileApp.notifications.remove'), cancelLabel: t('mobileApp.cancel'), destructive: true,
    })) return;
    setBusy(true);
    setTested(null);
    try { await call('POST', '/push/devices/remove', { id }); await load(); } catch (error) { setFailure(codeOf(error)); }
    setBusy(false);
  };

  // Its registration went with the send: no line below is left to say why.
  const lost = (id: string | undefined): boolean => status !== null && !status.devices.some((device) => device.id === id);
  const latest = status?.last;
  const vanished = tested?.code && lost(tested.id) ? explain(tested.code)
    : latest?.code === 'push_device_gone' && !status?.devices.some((device) => device.registeredAt > latest.at) ? outcome(latest) : null;

  return (
    <Section title={t('mobileApp.notifications.title')} hint={t(on ? 'mobileApp.notifications.hint' : 'mobileApp.notifications.paused')}>
      {failure !== null && <Notice tone="action"><p>{explain(failure)}</p></Notice>}
      {vanished !== null && <Notice tone="action"><p>{vanished}</p></Notice>}
      {status?.devices.length === 0 && <p className={HINT}>{t('mobileApp.notifications.empty')}</p>}
      {status && status.devices.length > 0 && (
        <ul className="space-y-2">
          {status.devices.map((device) => {
            const date = formatDateTime(device.registeredAt, { dateStyle: 'medium' });
            const name = device.access === undefined ? undefined : names.get(device.access);
            return (
            <li key={device.id} className={`${CARD} space-y-2`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[12.5px] font-medium tabular-nums">{name === undefined ? t('mobileApp.notifications.device', { date }) : t('mobileApp.notifications.named', { name, date })}</p>
                  <p className={device.last && !device.last.ok ? 'text-[11.5px] text-destructive' : 'text-[11.5px] text-muted-foreground'}>
                    {device.last ? outcome(device.last) : t('mobileApp.notifications.never')}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-2">
                  {on && <Button type="button" size="sm" variant="outline" className={ACTION} disabled={busy} onClick={() => void test(device.id)}>{t('mobileApp.notifications.test')}</Button>}
                  <Button type="button" size="sm" variant="ghost" className={`${ACTION} text-destructive`} disabled={busy} onClick={() => void remove(device.id)}>{t('mobileApp.notifications.remove')}</Button>
                </div>
              </div>
              {on && administers && device.last?.code === 'push_not_allowed' && <AllowHost host="exp.host" onAllowed={() => void test(device.id)} />}
              {tested?.id === device.id && tested.code === null && <p role="status" className={HINT}>{t('mobileApp.notifications.sent')}</p>}
              {/* Refused before any send (too soon, phone gone): the line above knows nothing about it. */}
              {tested?.id === device.id && tested.code !== null && device.last?.code !== tested.code && <p role="alert" className="text-[12px] text-destructive">{explain(tested.code)}</p>}
            </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
