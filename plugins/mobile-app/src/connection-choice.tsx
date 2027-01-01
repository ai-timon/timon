/** How the phone reaches this computer: three ways, one at a time. */
import { createElement, useEffect, useState, type ReactElement } from 'react';
import { cn } from '@timon/ui';
import { call, type State, type Via } from './api.js';
import { CloudflareSteps } from './cloudflare-steps.js';
import { confirmChange, dependsOnRelay, switchTitle } from './confirm-change.js';
import { type Act, CARD, HINT, Section } from './parts.js';
import { RelayProblem } from './relay-problem.js';
import { t } from './strings.js';

const WAYS: readonly Via[] = ['shared', 'tailscale', 'cloudflare'];

function Way({ via, why, chosen, disabled, onChoose }: { via: Via; why: string; chosen: boolean; disabled: boolean; onChoose: () => void }): ReactElement {
  return (
    <label className={cn('flex min-w-0 items-start gap-2 rounded-md px-3 py-2.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
      chosen ? 'bg-primary/10' : 'bg-muted/30', disabled ? 'cursor-default' : 'cursor-pointer')}>
      <input type="radio" name="mobile-app-connection" value={via} checked={chosen} disabled={disabled} onChange={onChoose} className="mt-0.5 size-3.5 shrink-0 accent-primary" />
      <span className="min-w-0 leading-snug">
        <span className={cn('block text-[12.5px] font-medium', disabled && !chosen && 'text-muted-foreground')}>{t(`mobileApp.connection.${via}.name`)}</span>
        <span className="block text-[11.5px] text-muted-foreground">{why}</span>
      </span>
    </label>
  );
}

/** What setting the relay up again gets out of. */
const SETUP_PROBLEMS = new Set(['host_not_allowed', 'login_invalid', 'relay_dns', 'relay_private', 'relay_unreachable']);

/** What no relay works without. */
const KEY_PROBLEMS = new Set(['identity_unreadable', 'setup_required']);

/** The steps again, folded: a new relay takes the place of the one in use. */
function SetupAgain({ problem, ...props }: { state: State; busy: boolean; act: Act; problem: boolean }): ReactElement {
  // The problem opens the setup, and only the person closes it: the relay may answer again while they type.
  const [open, setOpen] = useState(problem);
  useEffect(() => { if (problem) setOpen(true); }, [problem]);
  return (
    <details className={CARD} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-[12px] text-muted-foreground">{t('mobileApp.cloudflare.redo')}</summary>
      <div className="pt-3"><CloudflareSteps {...props} /></div>
    </details>
  );
}

export function ConnectionChoice({ state, busy, act }: { state: State; busy: boolean; act: Act }): ReactElement {
  // A connection that has something to set up first: until that is done, the one in use stays.
  const [asked, setAsked] = useState<Via | null>(null);
  useEffect(() => { setAsked(null); }, [state.via]);
  const shown = asked ?? state.via;
  const setupProblem = state.on && SETUP_PROBLEMS.has(state.relay.problem ?? '');

  const choose = async (via: Via): Promise<void> => {
    if (via === state.via) { setAsked(null); return; }
    if (via === 'cloudflare' && !state.cloudflareReady) { setAsked(via); return; }
    if (dependsOnRelay(state) && !await confirmChange(switchTitle(via))) return;
    setAsked(null);
    await act(() => call('POST', '/connection', { via }));
  };
  const setup = shown === 'cloudflare' && state.administers;
  const first = shown !== state.via || !state.origin || state.pending !== null;
  const host = state.origin ? new URL(state.origin).host : null;
  return (
    <Section title={t('mobileApp.connection.title')}>
      <div role="radiogroup" aria-label={t('mobileApp.connection.title')} className="grid gap-2 sm:grid-cols-3">
        {WAYS.map((via) => {
          const coming = via === 'shared' && !state.sharedRelay;
          return (
            <Way key={via} via={via} why={t(coming ? 'mobileApp.connection.shared.coming' : `mobileApp.connection.${via}.why`)} chosen={shown === via}
              onChoose={() => void choose(via)} disabled={busy || !state.administers || coming} />
          );
        })}
      </div>
      {/* Over Tailscale nothing else on the page says it: a relay needs this computer's key. */}
      {setup && state.via === 'tailscale' && KEY_PROBLEMS.has(state.relay.problem ?? '') && <RelayProblem state={state} busy={busy} act={act} />}
      {setup && first && (
        <div className={`${CARD} space-y-3`}>
          {asked && <p className={HINT}>{t('mobileApp.connection.meanwhile', { name: t(`mobileApp.connection.${state.via}.name`) })}</p>}
          <CloudflareSteps state={state} busy={busy} act={act} />
        </div>
      )}
      {!asked && state.via !== 'tailscale' && host && !state.pending && <p className={HINT}>{t('mobileApp.connection.relay', { host })}</p>}
      {setup && !first && <SetupAgain key={state.origin} problem={setupProblem} state={state} busy={busy} act={act} />}
      {shown === 'tailscale' && <p className={HINT}>{t('mobileApp.connection.tailscale.need')}</p>}
    </Section>
  );
}
