/**
 * A relay of the person's own, in three steps: open Cloudflare, paste the key,
 * set it up. The key stays in this field; the daemon uses it once and keeps nothing.
 */
import { createElement, Fragment, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Button, cn } from '@timon/ui';
import { AllowHost } from './allow-host.js';
import { call, codeOf, type CloudflareAccount, type State } from './api.js';
import { addressTitle, confirmChange, switchTitle } from './confirm-change.js';
import { ACTION, type Act, FIELD, HINT, LINK, Notice } from './parts.js';
import { explain, t } from './strings.js';

/** After that long, the page says that it is unusual. */
const LONG_WAIT_MS = 10 * 60_000;
const KEY_MIN = 30;

/** `arrived`: the step before just ended and took its field away; the focus comes here, and the title is read out. */
function Step({ number, title, state, always, arrived, children }: {
  number: number; title: string; state: 'done' | 'active' | 'todo'; always?: boolean; arrived?: boolean; children?: ReactNode;
}): ReactElement {
  const heading = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (arrived) heading.current?.focus(); }, [arrived]);
  return (
    <li className="flex gap-3">
      <span aria-hidden className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-medium tabular-nums',
        state === 'active' ? 'bg-primary text-primary-foreground' : state === 'done' ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground')}>
        {state === 'done' ? <Check className="size-3.5" /> : number}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <p ref={heading} tabIndex={-1} className={cn('text-[12.5px] font-medium leading-6 outline-none', state === 'todo' && 'text-muted-foreground')}>{title}</p>
        {(always || state !== 'todo') && children}
      </div>
    </li>
  );
}

export function CloudflareSteps({ state, busy, act }: { state: State; busy: boolean; act: Act }): ReactElement {
  const [key, setKey] = useState('');
  const [opened, setOpened] = useState(false);
  const [accounts, setAccounts] = useState<CloudflareAccount[] | null>(null);
  const [account, setAccount] = useState('');
  const [refused, setRefused] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [redo, setRedo] = useState(false);
  const [again, setAgain] = useState(false);

  if (state.pending && !redo) {
    const long = Date.now() - state.pending.since > LONG_WAIT_MS;
    return (
      <div role="status" className="space-y-1">
        <p className="text-[12.5px] font-medium">{t('mobileApp.cloudflare.waitingTitle')}</p>
        <p className={HINT}>{t(long ? 'mobileApp.cloudflare.waitingLong' : 'mobileApp.cloudflare.waiting')}</p>
        {long && <Button type="button" size="sm" variant="outline" className={ACTION} onClick={() => setRedo(true)}>{t('mobileApp.cloudflare.redo')}</Button>}
      </div>
    );
  }

  const check = (value: string): Promise<void> => act(async () => {
    setRefused(false);
    const answer = await call<{ accounts: CloudflareAccount[] }>('POST', '/cloudflare/accounts', { token: value.trim() }).catch((error: unknown) => {
      if (codeOf(error) !== 'cloudflare_denied') throw error;
      return null;
    });
    if (!answer) { setRefused(true); return; }
    const { accounts: found } = answer;
    setAccounts(found);
    setAccount(found[0]?.id ?? '');
  });
  const install = async (): Promise<void> => {
    const send = (move: boolean): Promise<unknown> => call('POST', '/cloudflare/install', { token: key.trim(), account, move });
    setInstalling(true);
    await act(async () => {
      try {
        await send(false);
      } catch (error) {
        // Only the account tells the address. Nothing is published yet when it is another one than the paired phones know.
        if (codeOf(error) !== 'relay_moves') throw error;
        if (!await confirmChange(state.via === 'cloudflare' ? addressTitle() : switchTitle('cloudflare'))) return;
        await send(true);
      }
      setKey('');
      setAccounts(null);
      setRedo(false);
    });
    setInstalling(false);
  };
  const usable = key.trim().length >= KEY_MIN;
  const only = accounts?.length === 1 ? accounts[0] : undefined;

  return (
    <ol className="space-y-4">
      <Step number={1} title={t('mobileApp.cloudflare.step1')} state={accounts || opened || usable ? 'done' : 'active'}>
        {!accounts && (
          <>
            <Button asChild size="sm" variant={opened ? 'outline' : 'default'} className={ACTION}>
              <a href={state.cloudflareTokenUrl} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)}>{t('mobileApp.cloudflare.open')}</a>
            </Button>
            <p className={HINT}>
              {t('mobileApp.cloudflare.how')}{' '}
              <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener noreferrer" className={LINK}>{t('mobileApp.cloudflare.signUp')}</a>
            </p>
          </>
        )}
      </Step>
      {/* Always there: the key may already be copied, from before this page was opened. */}
      <Step number={2} always title={t('mobileApp.cloudflare.step2')} state={accounts ? 'done' : opened || usable ? 'active' : 'todo'}>
        {!accounts && (
          <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (usable) void check(key); }}>
            <input type="password" autoComplete="new-password" autoCapitalize="none" spellCheck={false} maxLength={400} className={FIELD} readOnly={busy} autoFocus={again}
              aria-label={t('mobileApp.cloudflare.step2')} value={key} onChange={(event) => setKey(event.target.value)}
              onPaste={(event) => {
                if (busy) return;
                // Pasting is enough: the key is checked at once.
                const pasted = event.clipboardData.getData('text').trim();
                if (pasted.length < KEY_MIN) return;
                event.preventDefault();
                setKey(pasted);
                void check(pasted);
              }} />
            <Button type="submit" size="sm" variant="outline" className="h-8 text-[12px] [@media_(pointer:coarse)]:h-11" disabled={busy || !usable}>{t('mobileApp.cloudflare.check')}</Button>
          </form>
        )}
        {!accounts && refused && (
          <Notice tone="action">
            <p>{explain('cloudflare_denied')}</p>
            <AllowHost host="api.cloudflare.com" onAllowed={() => void check(key)} />
          </Notice>
        )}
      </Step>
      <Step number={3} arrived={accounts !== null} title={t('mobileApp.cloudflare.step3')} state={accounts ? 'active' : 'todo'}>
        {only
          ? <p className={HINT}>{t('mobileApp.cloudflare.account', { name: only.name })}</p>
          : (
            <select className={FIELD} aria-label={t('mobileApp.cloudflare.accountChoose')} disabled={busy} value={account} onChange={(event) => setAccount(event.target.value)}>
              {accounts?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" className={ACTION} disabled={busy || !account} onClick={() => void install()}>{t(installing ? 'mobileApp.cloudflare.installing' : 'mobileApp.cloudflare.install')}</Button>
          <Button type="button" size="sm" variant="ghost" className={ACTION} disabled={busy} onClick={() => { setAccounts(null); setKey(''); setAgain(true); }}>{t('mobileApp.cloudflare.otherKey')}</Button>
        </div>
      </Step>
    </ol>
  );
}
