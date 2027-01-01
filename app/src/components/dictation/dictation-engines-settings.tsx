'use client';

import { useEffect, useReducer, useState, type ReactElement } from 'react';

import { Button } from '@/components/kit/actions/button';
import { Select, type SelectOption } from '@/components/kit/actions/select';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { Breadcrumb } from '@/components/provider-page/provider-page';
import { scopeLabel } from '@/components/settings/settings-parts';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import {
  dictationChoice, dictationChoiceResetFrom, dismissDictationChoiceReset, resetDictationChoice, setDictationChoice,
  subscribeDictationChoice, type DictationChoice,
} from '@/lib/dictation/choice';
import { decideEngineConsent, engineConsent, forgetEngineConsent, subscribeEngineConsent, type EngineConsent } from '@/lib/dictation/consent';
import { dictationPluginLabel, engineDestination, isProductEngine, voiceDestinationLine } from '@/lib/dictation/destination';
import { dictationEngines, subscribeDictationEngines, type RegisteredEngine } from '@/lib/dictation/engines';
import { DictationSettingsPageProvider } from '@/lib/dictation/settings-page';
import { choiceGone, choiceLabel, currentDictationRoute, routeEngineId, webSpeechOffered } from '@/lib/dictation/recognition';
import { t } from '@/lib/i18n';
import { pluginsListed, subscribePluginSync } from '@/lib/plugin-host/loader';
import { PluginBoundary } from '@/lib/plugin-host/plugin-boundary';
import { settingsSlotForGroup } from '@/lib/plugin-host/settings-slots';
import { slotEntries } from '@/lib/plugin-host/slots';

import { presentEngineConsent, useActiveMachineName } from './engine-consent-card';

type VoiceNavigation = {
  requested?: string;
  open: (engineId: string) => void;
  back: () => void;
};

/** Choosing opens the consent card but never grants microphone access by itself. */
export function DictationEnginesSettings({ navigation, overview }: {
  navigation: VoiceNavigation;
  overview: (controls: ReactElement) => ReactElement;
}): ReactElement | null {
  const [, repaint] = useReducer((n: number) => n + 1, 0);
  const [mounted, setMounted] = useState(false);
  const machine = useActiveMachineName();
  useEffect(() => {
    setMounted(true);
    // A chosen engine whose plugin went away is reset here too, and said.
    const reconcile = () => {
      const choice = dictationChoice();
      if (choiceGone(choice, pluginsListed())) resetDictationChoice(choiceLabel(choice));
      repaint();
    };
    const offEngines = subscribeDictationEngines(reconcile);
    const offConsent = subscribeEngineConsent(reconcile);
    const offChoice = subscribeDictationChoice(repaint);
    const offSync = subscribePluginSync(reconcile);
    reconcile();
    return () => { offEngines(); offConsent(); offChoice(); offSync(); };
  }, []);
  if (!mounted) return null;
  const engines = dictationEngines();
  // A bookmarked page does not select its engine or grant it microphone access.
  const page = engines.find(({ engine }) => engine.id === navigation.requested);
  if (page?.engine.settingsPageTitle) {
    return (
      <div className="flex flex-col gap-5">
        <Breadcrumb root={t('settingsDialog.tab.voice.dictation')} name={page.engine.settingsPageTitle} onBack={navigation.back} />
        <EnginePanel key={engineKey(page.pluginId, page.engine.id)} entry={page} navigation={navigation} isOpen />
      </div>
    );
  }
  const choice = dictationChoice();
  const resetFrom = dictationChoiceResetFrom();
  const route = currentDictationRoute();
  const inUse = routeEngineId(route);
  const web = webSpeechOffered();
  // A chosen engine keeps its settings even if it cannot start. In automatic
  // mode only the actual route can tell us whose panel and destination to show.
  const active = engines.find(({ pluginId, engine }) => choice.kind === 'engine'
    ? pluginId === choice.pluginId && engine.id === choice.engineId
    : engine.id === inUse);
  const missing = choice.kind === 'engine' && !active;
  const value = choice.kind === 'engine' ? engineKey(choice.pluginId, choice.engineId) : choice.kind;
  const autoLabel = route === 'web-speech' ? t('dictation.choice.webSpeech') : active?.engine.label;
  const choose = (next: DictationChoice) => {
    setDictationChoice(next);
    if (next.kind !== 'engine') return;
    if (engineConsent(next.pluginId, next.engineId) === 'ask') {
      presentEngineConsent({ pluginId: next.pluginId, engineId: next.engineId, engineLabel: next.label });
    }
  };

  const unavailable = route.startsWith('unavailable');
  const automatic = choice.kind === 'auto' ? autoLabel : undefined;
  const destination = active ? voiceDestinationLine(engineDestination(active.pluginId, active.engine.id), machine)
    : route === 'web-speech' ? t('dictation.choice.webSpeechHint') : undefined;
  const options: SelectOption[] = [
    { value: 'auto', label: t('dictation.choice.auto') },
    ...(web || choice.kind === 'web-speech' ? [{
      value: 'web-speech',
      label: web ? t('dictation.choice.webSpeech') : t('dictation.choice.unavailableOption', { engine: t('dictation.choice.webSpeech') }),
      disabled: !web,
    }] : []),
    ...engines.map((entry) => {
      const undeclared = engineConsent(entry.pluginId, entry.engine.id) === 'undeclared';
      return {
        value: engineKey(entry.pluginId, entry.engine.id), label: optionLabel(entry),
        disabled: undeclared, hint: undeclared ? t('dictation.engines.undeclared') : undefined,
      };
    }),
    ...(missing ? [{ value, label: t('dictation.choice.unavailableOption', { engine: choice.label }), disabled: true }] : []),
  ];

  const controls = (
    <>
      {resetFrom ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-kit-card bg-warning/10 py-2.5 pe-2.5 ps-4 text-kit-ui">
          <span className="min-w-0 flex-1">{t('dictation.choice.resetNotice', { engine: resetFrom })}</span>
          <Button size="sm" variant="ghost" onClick={dismissDictationChoiceReset}>{t('dictation.choice.dismiss')}</Button>
        </div>
      ) : null}
      <SettingsSection title={t('dictation.choice.section')} scope={scopeLabel('device')}>
        <SettingsRow variant="select" title={t('dictation.choice.title')}
          description={destination || unavailable ? (
            <>
              {destination && automatic ? t('dictation.destination.engineLine', { engine: automatic, line: destination }) : destination}
              {unavailable ? <span role="status" className="block">{t('dictation.choice.chosenUnavailable')}</span> : null}
            </>
          ) : undefined}
          control={(p) => (
            <Select {...p} size="sm" className="max-w-64" value={value} options={options}
              onValueChange={(next) => {
                if (next === 'auto' || next === 'web-speech') return choose({ kind: next });
                const entry = engines.find(({ pluginId, engine }) => engineKey(pluginId, engine.id) === next);
                if (entry) choose({ kind: 'engine', pluginId: entry.pluginId, engineId: entry.engine.id, label: entry.engine.label });
              }} />
          )} />
        {active && !isProductEngine(active.pluginId) ? <ConsentRow entry={active} machine={machine} inUse={inUse === active.engine.id} /> : null}
      </SettingsSection>
      {/* Outside the group: an engine's package draws its own, and an older one draws none. */}
      {active ? <EnginePanel key={engineKey(active.pluginId, active.engine.id)} entry={active} navigation={navigation} /> : null}
    </>
  );
  return overview(controls);
}

/** An engine that already carries its plugin's name is not given it twice. */
function optionLabel({ pluginId, engine }: RegisteredEngine): string {
  const plugin = dictationPluginLabel(pluginId);
  return isProductEngine(pluginId) || engine.label.includes(plugin) ? engine.label : `${engine.label} · ${plugin}`;
}

function engineKey(pluginId: string, engineId: string): string {
  return `engine:${pluginId}:${engineId}`;
}

/**
 * The engine's settings panel, in the envelope of any slot
 * occupant: a panel that throws shows its error in place and the pane lives
 * on. A plugin that also grafted the same component in `settings.voice` (what
 * the SDK advised before the panel was painted here) keeps it there only,
 * rather than twice.
 */
function EnginePanel({ entry: { pluginId, engine, Panel }, navigation, isOpen = false }: {
  entry: RegisteredEngine;
  navigation: VoiceNavigation;
  isOpen?: boolean;
}): ReactElement | null {
  const grafted = slotEntries(settingsSlotForGroup('Voice')).some((entry) => entry.pluginId === pluginId && entry.Component === Panel);
  if (!isOpen && grafted) return null;
  const page = engine.settingsPageTitle
    ? { isOpen, open: () => navigation.open(engine.id), back: navigation.back }
    : null;
  return (
    <PluginBoundary pluginId={pluginId}>
      <DictationSettingsPageProvider value={page}><Panel /></DictationSettingsPageProvider>
    </PluginBoundary>
  );
}

const CONSENT_KEYS: Record<Exclude<EngineConsent, 'not-needed'>, string> = {
  granted: 'granted', refused: 'refused', ask: 'notAsked', undeclared: 'undeclared',
};

/** Whether a plugin's engine may hear this device, and the way to change that. */
function ConsentRow({ entry: { pluginId, engine }, machine, inUse }: {
  entry: RegisteredEngine;
  machine: string;
  inUse: boolean;
}): ReactElement | null {
  const { ask, question } = useInlineConfirm();
  const consent = engineConsent(pluginId, engine.id);
  if (consent === 'not-needed') return null;
  const withdraw = async () => {
    const yes = await ask({
      title: t('dictation.engines.withdrawConfirm', { engine: engine.label }),
      confirmLabel: t('dictation.engines.withdraw'),
      destructive: true,
    });
    if (yes) forgetEngineConsent(pluginId, engine.id);
  };
  return (
    <SettingsRow variant="action" title={t('dictation.consent.from', { plugin: dictationPluginLabel(pluginId) })}
      description={[t(`dictation.engines.${CONSENT_KEYS[consent]}`, { machine }), inUse && t('dictation.engines.inUse')].filter(Boolean).join(' ')}
      below={question()}
      control={(p) => consent === 'undeclared' ? <></> : consent === 'granted'
        ? <Button size="sm" aria-describedby={p['aria-describedby']} onClick={() => { void withdraw(); }}>{t('dictation.engines.withdraw')}</Button>
        : <Button size="sm" aria-describedby={p['aria-describedby']} onClick={() => { decideEngineConsent(pluginId, engine.id, 'granted'); }}>{t('dictation.consent.allow')}</Button>} />
  );
}
