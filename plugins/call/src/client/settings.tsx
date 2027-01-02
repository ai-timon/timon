/**
 * Settings › Voice › Calls: which engine carries the calls, on which account,
 * what the person allowed it, and the engine's own settings, which its package
 * paints.
 */
import { createElement, Fragment, useEffect, useId, useRef, useState, type ReactElement } from 'react';
import {
  callEngines, chooseAccount, chooseEngine, chosenAccount, chosenEngine, consentRequest, currentAccount, onAccountChange,
  SettingsSection, subscribeCallConsent, subscribeCallEngines, type AccountChoice, type VoiceAccount,
} from '@timon/system';
import { KitButton, KitSelect, KitSettingsRow, SlotKeyed } from '@timon/ui';
import { firstReopening, planAccounts, whenText } from './accounts.js';
import { CHANGED } from './engine.js';
import { t } from './strings.js';

const AUTO = 'auto';
/** Before an account's id, which an engine could have named `auto`. */
const PICKED = 'account:';
const idOf = (ref: { pluginId: string; engineId: string }): string => `${ref.pluginId}/${ref.engineId}`;

function accountInfo(accounts: readonly VoiceAccount[], choice: AccountChoice | null, chosen: VoiceAccount | undefined): { status?: string; hint: string } {
  if (!choice) {
    // The call also tries exhausted accounts last, in case the service has reopened them.
    if (!accounts.some(account => account.usable)) {
      const at = firstReopening(accounts);
      const status = at ? t('accountLimited', { when: whenText(at) }) : t('accountNone');
      return { status, hint: status };
    }
    const first = planAccounts(accounts, null).attempts[0]!;
    return { status: t('accountAutomatic', { account: first.label! }), hint: t('accountAutoHint') };
  }
  if (!chosen) return { status: t('accountMissing'), hint: t('accountGone', { account: choice.label }) };
  if (chosen.usable) return { hint: t('accountChosenHint') };
  if (!chosen.reopensAt) return { status: t('accountOffline'), hint: t('accountUnavailable') };
  const when = whenText(chosen.reopensAt);
  return { status: t('accountLimited', { when }), hint: t('accountUntil', { when }) };
}

/** Which of the person's accounts an engine runs on. Nothing for an engine that offers no choice. */
function AccountRow({ user, engine, several }: {
  user: string;
  engine: ReturnType<typeof callEngines>[number];
  /** Other engines are listed beside it: the row says which one it is about. */
  several: boolean;
}): ReactElement | null {
  const hintId = useId();
  const [accounts, setAccounts] = useState<readonly VoiceAccount[]>([]);
  const [, repaint] = useState(0);
  const latest = useRef(engine);
  latest.current = engine;
  const id = idOf(engine);
  useEffect(() => {
    let revision = 0;
    const read = () => {
      const current = ++revision;
      void latest.current.accounts({ forSettings: true }).then((listed) => {
        if (current === revision) setAccounts(listed ?? []);
      });
    };
    read();
    // Its package may have been turned on, or signed in, on this very page.
    window.addEventListener(CHANGED, read);
    return () => { revision++; window.removeEventListener(CHANGED, read); };
  }, [id]);
  if (accounts.length < 2) return null;

  const choice = chosenAccount(user, engine);
  const chosen = accounts.find((account) => account.id === choice?.id);
  const named = engine.accountProvider ? t('accountForCalls', { provider: engine.accountProvider }) : t('account');
  const label = several && !engine.accountProvider ? `${named} · ${engine.label}` : named;
  const { status, hint } = accountInfo(accounts, choice, chosen);
  const choose = (value: string) => {
    const picked = accounts.find((account) => PICKED + account.id === value);
    if (value !== AUTO && !picked) return;
    chooseAccount(user, engine, picked ? { id: picked.id, label: picked.label } : null);
    repaint((n) => n + 1);
  };
  return (
    <KitSettingsRow variant="select" title={label} description={<>{status ?? hint}<span id={hintId} hidden>{hint}</span></>}
      control={(p) => (
        <KitSelect {...p} size="sm" className="max-w-64" aria-describedby={hintId} title={hint} value={choice ? PICKED + choice.id : AUTO} onValueChange={choose}
          options={[
            { value: AUTO, label: t('engineAuto') },
            ...accounts.map((account) => ({
              value: PICKED + account.id,
              label: account.detail && account.detail !== account.label ? `${account.label} · ${account.detail}` : account.label,
            })),
            ...(choice && !chosen ? [{ value: PICKED + choice.id, label: choice.label, disabled: true }] : []),
          ]} />
      )} />
  );
}

export function settingsOf(choiceChanged: () => void): () => ReactElement | null {
  return function CallSettings() {
    // Everything below is read as it is painted: an engine, a choice or an answer that changes paints it again.
    const [, repaint] = useState(0);
    useEffect(() => {
      const again = () => repaint((n) => n + 1);
      const offs = [subscribeCallEngines(again), subscribeCallConsent(again), onAccountChange(again)];
      return () => { for (const off of offs) off(); };
    }, []);
    const user = currentAccount();
    if (!user) return null;

    const engines = callEngines('voice');
    const choice = chosenEngine(user, 'voice');
    const gone = choice && !engines.some((engine) => idOf(engine) === idOf(choice)) ? choice : null;
    const choose = (id: string) => {
      const engine = engines.find((one) => idOf(one) === id);
      if (id !== AUTO && !engine) return;
      chooseEngine(user, 'voice', engine ? { pluginId: engine.pluginId, engineId: engine.engineId, label: engine.label } : null);
      repaint((n) => n + 1);
      choiceChanged();
    };

    return (
      <>
        <SettingsSection title={t('settingsTitle')} scope={t('forYou')}>
          {engines.length === 0 && !gone && <p role="status" className="px-4 py-3 text-kit-ui text-kit-muted-foreground">{t('noEngine')}</p>}
          {engines.length === 1 && !gone && (
            <KitSettingsRow variant="value" title={t('engine')} control={() => <span className="text-kit-ui text-kit-foreground-2">{engines[0]!.label}</span>} />
          )}
          {(engines.length > 1 || gone) && (
            <KitSettingsRow variant="select" title={t('engine')} description={gone ? t('engineGone', { engine: gone.label }) : undefined}
              control={(p) => (
                <KitSelect {...p} size="sm" className="max-w-64" value={choice ? idOf(choice) : AUTO} onValueChange={choose}
                  options={[
                    { value: AUTO, label: t('engineAuto') },
                    ...engines.map((engine) => ({ value: idOf(engine), label: engine.label })),
                    ...(gone ? [{ value: idOf(gone), label: gone.label, disabled: true }] : []),
                  ]} />
              )} />
          )}
          {engines.map((engine) => <AccountRow key={`${user}/${idOf(engine)}`} user={user} engine={engine} several={engines.length > 1} />)}
          {engines.map((engine) => <ConsentRow key={idOf(engine)} user={user} engine={engine} />)}
        </SettingsSection>
        {engines.map((engine) => (
          <SettingsSection key={idOf(engine)} title={engine.label}>
            <SlotKeyed name="voice.engine" entryKey={engine.engineId} />
          </SettingsSection>
        ))}
      </>
    );
  };
}

/** What the person answered when a call first asked, and the way to be asked again. */
function ConsentRow({ user, engine }: { user: string; engine: ReturnType<typeof callEngines>[number] }): ReactElement | null {
  const consent = consentRequest(user, 'voice', engine);
  if (!consent || consent.decision === 'ask') return null;
  return (
    <KitSettingsRow variant="action" title={t('consent')}
      description={<span role="status">{t(consent.decision === 'refused' ? 'consentRefused' : 'consentGranted', { engine: engine.label })}</span>}
      control={(p) => <KitButton size="sm" aria-describedby={p['aria-describedby']} onClick={() => { consent.decide(null); }}>{t('consentAgain')}</KitButton>} />
  );
}
