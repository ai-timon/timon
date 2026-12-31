/** The relay stopped, or this computer's key cannot be read: the reason and the way out. */
import { createElement, type ReactElement } from 'react';
import { Button, confirmAction, formatDateTime } from '@timon/ui';
import { AllowHost } from './allow-host.js';
import { call, type State } from './api.js';
import { ACTION, type Act, Notice } from './parts.js';
import { removePhone } from './phones.js';
import { explain, t } from './strings.js';

/** Interruptions that end by themselves; the others wait for someone. */
export const PASSING = new Set(['relay_unreachable', 'relay_dns']);

/** The host of the relay as the manifest names it: a relay of the person's Cloudflare account is under one wildcard. */
function declaredHost(state: State): string | null {
  const host = (state.pending?.origin ?? state.origin)?.replace('https://', '');
  if (!host) return null;
  return state.via === 'cloudflare' ? '*.workers.dev' : host;
}

/** The relay stopped answering, or refused: what happened and the way out. */
export function RelayProblem({ state, busy, act }: { state: State; busy: boolean; act: Act }): ReactElement | null {
  const { problem, since } = state.relay;
  if (!state.on || !problem) return null;
  const unreadable = problem === 'identity_unreadable';
  const refused = problem === 'relay_denied' && state.administers ? declaredHost(state) : null;
  const startOver = async (): Promise<void> => {
    const yes = await confirmAction({
      title: t('mobileApp.repair.confirm'), description: t('mobileApp.repair.effects', { count: state.phones.length }),
      confirmLabel: t('mobileApp.repair.start'), cancelLabel: t('mobileApp.cancel'), destructive: true,
    });
    if (!yes) return;
    await act(async () => {
      for (const phone of state.phones) await removePhone(phone);
      await call('POST', '/repair');
    });
  };
  return (
    <Notice tone={PASSING.has(problem) ? 'action' : 'blocked'}>
      <p>{explain(problem)}</p>
      {unreadable && <p className="text-muted-foreground">{t('mobileApp.repair.hint')}</p>}
      {since !== null && <p className="tabular-nums text-muted-foreground">{t('mobileApp.lastAnswer', { date: formatDateTime(since, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>}
      <div className="flex flex-wrap gap-2">
        {refused && <AllowHost key={refused} host={refused} onAllowed={() => void act(() => call('POST', '/retry'))} />}
        <Button type="button" size="sm" variant="outline" className={ACTION} disabled={busy} onClick={() => void act(() => call('POST', '/retry'))}>{t('mobileApp.retry')}</Button>
        {unreadable && state.administers && (
          <Button type="button" size="sm" variant="ghost" className={ACTION} disabled={busy} onClick={() => void startOver()}>{t('mobileApp.repair.start')}</Button>
        )}
      </div>
    </Notice>
  );
}
