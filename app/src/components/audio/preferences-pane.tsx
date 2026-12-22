'use client';

/**
 * Preferences of the pop-up: every change applies and is stored at once. The
 * working folder is only shown and checked — changing it changes what the
 * agent may reach, which stays in the agent's own editor with its Save.
 */

import { useEffect, useState } from 'react';

import { openAgentEditor } from '@/components/agent-editor/agent-editor-modal';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';
import { regionalTag } from '@/lib/intl';
import {
  BOUNDS, DEFAULT_PREFERENCES, FONT_CHOICES, checkFolder, savePreferences, usePreferences,
  type AudioPreferences, type FolderStatus,
} from '@/lib/audio/preferences';
import { canSpeak, speak } from '@/lib/audio/speech';

/** The system's voices: some engines only list them after `voiceschanged`. */
function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!canSpeak()) return;
    const synth = window.speechSynthesis;
    const read = () => setVoices(synth.getVoices?.() ?? []);
    read();
    synth.addEventListener?.('voiceschanged', read);
    return () => synth.removeEventListener?.('voiceschanged', read);
  }, []);
  return voices;
}

const SELECT = 'mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5';

function Range({ name, label, step, shown }: { name: 'rate' | 'volume' | 'fontSize' | 'width' | 'height'; label: string; step: number; shown: string }) {
  const preferences = usePreferences();
  const [min, max] = BOUNDS[name];
  return (
    <label className="block">
      <span className="flex justify-between gap-2 text-muted-foreground"><span>{label}</span><span>{shown}</span></span>
      <input
        type="range"
        data-preference={name}
        className="w-full accent-primary"
        min={min}
        max={max}
        step={step}
        value={preferences[name]}
        onChange={(event) => savePreferences({ ...preferences, [name]: Number(event.target.value) })}
      />
    </label>
  );
}

export function PreferencesPane({ agentName, cwd, gptLive, onLeave }: {
  agentName: string;
  cwd: string | null;
  gptLive: boolean;
  onLeave: () => void;
}) {
  const preferences = usePreferences();
  const voices = useVoices();
  const set = (patch: Partial<AudioPreferences>) => savePreferences({ ...preferences, ...patch });
  const voiceMissing = preferences.voiceURI !== null && !voices.some((v) => v.voiceURI === preferences.voiceURI);
  // The interface's language first: the list of a desktop can hold dozens.
  const language = regionalTag().slice(0, 2);
  const sorted = [...voices].sort((a, b) => Number(!a.lang.startsWith(language)) - Number(!b.lang.startsWith(language)) || a.name.localeCompare(b.name));

  const [folder, setFolder] = useState<FolderStatus | 'checking'>('checking');
  useEffect(() => {
    if (!cwd) return;
    let alive = true;
    setFolder('checking');
    void checkFolder(cwd).then((status) => { if (alive) setFolder(status); });
    return () => { alive = false; };
  }, [cwd]);

  return (
    <div className="space-y-4 pt-2">
      <section className="space-y-3">
        <h4 className="font-semibold">{t('audioPanel.voice')}</h4>
        {canSpeak() ? (
          <>
            <label className="block">
              <span className="text-muted-foreground">{t('audioPanel.voiceChoice')}</span>
              <select data-preference="voiceURI" className={SELECT} value={preferences.voiceURI ?? ''} onChange={(event) => set({ voiceURI: event.target.value || null })}>
                <option value="">{t('audioPanel.systemDefault')}</option>
                {voiceMissing && <option value={preferences.voiceURI ?? ''}>{t('audioPanel.voiceMissing')}</option>}
                {sorted.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{`${v.name} (${v.lang})`}</option>)}
              </select>
            </label>
            {voiceMissing && <p className="text-muted-foreground">{t('audioPanel.voiceMissingNote')}</p>}
            <Range name="rate" label={t('audioPanel.rate')} step={0.1} shown={`×${preferences.rate.toFixed(1)}`} />
            <Range name="volume" label={t('audioPanel.volume')} step={0.05} shown={`${Math.round(preferences.volume * 100)} %`} />
            <Button variant="outline" size="sm" onClick={() => speak(t('audioPanel.testSentence'))}>{t('audioPanel.previewVoice')}</Button>
          </>
        ) : <p className="text-muted-foreground">{t('audioPanel.voiceUnsupported')}</p>}
        {gptLive && <p className="text-muted-foreground">{t('audioPanel.gptLiveUnsupported')}</p>}
      </section>

      <section className="space-y-3">
        <h4 className="font-semibold">{t('audioPanel.appearance')}</h4>
        <p className="text-muted-foreground">{t('audioPanel.appearanceScope')}</p>
        <label className="block">
          <span className="text-muted-foreground">{t('audioPanel.font')}</span>
          <select data-preference="font" className={SELECT} value={preferences.font} onChange={(event) => set({ font: event.target.value as AudioPreferences['font'] })}>
            {FONT_CHOICES.map((font) => <option key={font} value={font}>{t(`audioPanel.fonts.${font}`)}</option>)}
          </select>
        </label>
        <Range name="fontSize" label={t('audioPanel.fontSize')} step={1} shown={`${preferences.fontSize} px`} />
        <Range name="width" label={t('audioPanel.width')} step={20} shown={`${preferences.width} px`} />
        <Range name="height" label={t('audioPanel.height')} step={20} shown={`${preferences.height} px`} />
      </section>

      <Button variant="secondary" size="sm" data-reset-preferences="" onClick={() => savePreferences(DEFAULT_PREFERENCES)}>
        {t('audioPanel.reset')}
      </Button>

      <details>
        <summary className="cursor-pointer font-semibold">{t('audioPanel.advanced')}</summary>
        <div className="mt-2 space-y-3">
          <div>
            <p className="text-muted-foreground">{t('audioPanel.workingFolder')}</p>
            <p className="break-all" data-folder-status={cwd ? folder : 'none'}>{cwd ?? t('audioPanel.unavailable')}</p>
            {cwd && <p className={folder === 'unavailable' ? 'text-destructive' : 'text-muted-foreground'}>{t(`audioPanel.folder.${folder}`)}</p>}
            <Button variant="outline" size="sm" className="mt-1" onClick={() => { onLeave(); openAgentEditor({ agent: agentName }); }}>
              {t('audioPanel.changeInAgent')}
            </Button>
          </div>
          <div>
            <p className="text-muted-foreground">{t('audioPanel.exportFolder')}</p>
            <p>{t('audioPanel.exportUnsupported')}</p>
          </div>
        </div>
      </details>
    </div>
  );
}
