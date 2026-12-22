'use client';

/**
 * The composer's audio pop-up: what captures and what plays right now, the two
 * cuts, explicit tests, measured latencies, and the preferences tab.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { captureErrorCode } from '@/lib/dictation/audio-capture';
import { dictationEngine } from '@/lib/dictation/engines';
import { routeEngineId, useDictationRoute } from '@/lib/dictation/recognition';
import { t } from '@/lib/i18n';
import { regionalTag } from '@/lib/intl';
import { openSettingsFromAnywhere } from '@/lib/settings-navigation';
import { cn } from '@/lib/utils';
import {
  LATENCY_KEYS, setAudioError, setMicCut, setVoiceCut, useAudioState, type AudioState,
} from '@/lib/audio/audio-state';
import { listInputDevices, loadInputDevice, saveInputDevice, type InputDevice } from '@/lib/audio/devices';
import { MicCutError, startMicTest } from '@/lib/audio/mic-test';
import { popupStyle, usePreferences } from '@/lib/audio/preferences';
import { canSpeak, speak, stopSpeaking } from '@/lib/audio/speech';
import { PreferencesPane } from './preferences-pane';

export type AudioPanelProps = {
  agentName: string;
  cwd: string | null;
  /** The chat's dictation is open. */
  recording: boolean;
  /** The agent is working on a turn. */
  responding: boolean;
  /** A GPT-Live conversation can be started here. */
  gptLive: boolean;
};

export type AudioStatus = 'error' | 'listening' | 'transcribing' | 'playing' | 'responding' | 'ready';

/** One word for what goes on, the most urgent first. Cuts are shown apart. */
export function audioStatus(state: AudioState, recording: boolean, responding: boolean): AudioStatus {
  if (state.error && state.error !== 'device-fallback') return 'error';
  if (recording) return state.transcribing ? 'transcribing' : 'listening';
  if (state.playing) return 'playing';
  return responding ? 'responding' : 'ready';
}

export function AudioPanel(props: AudioPanelProps) {
  const [open, setOpen] = useState(false);
  const { micCut, voiceCut } = useAudioState();
  const preferences = usePreferences();
  const Icon = micCut ? MicOff : voiceCut ? VolumeX : SlidersHorizontal;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          data-audio-panel-trigger=""
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full transition-colors hover:bg-foreground/[0.07]',
            micCut || voiceCut ? 'text-destructive' : 'text-muted-foreground hover:text-foreground',
          )}
          title={t('audioPanel.open')}
          aria-label={t('audioPanel.open')}
        >
          <Icon className="size-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="block overflow-y-auto p-4" style={popupStyle(preferences)}>
        <DialogTitle className="text-[1.15em]">{t('audioPanel.title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('audioPanel.description')}</DialogDescription>
        <Tabs defaultValue="audio" className="mt-3">
          <TabsList>
            <TabsTrigger value="audio">{t('audioPanel.tabAudio')}</TabsTrigger>
            <TabsTrigger value="preferences">{t('audioPanel.tabPreferences')}</TabsTrigger>
          </TabsList>
          {/* Unmounted when closed or hidden: a running test releases its microphone. */}
          <TabsContent value="audio"><AudioPane {...props} onLeave={() => setOpen(false)} /></TabsContent>
          <TabsContent value="preferences">
            <PreferencesPane agentName={props.agentName} cwd={props.cwd} gptLive={props.gptLive} onLeave={() => setOpen(false)} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right">{value}</dd>
    </div>
  );
}

function AudioPane({ recording, responding, gptLive, onLeave }: AudioPanelProps & { onLeave: () => void }) {
  const state = useAudioState();
  const route = useDictationRoute();
  // Web Speech opens its own microphone: no device of ours reaches it.
  const browserDictation = route === 'web-speech';
  const engineId = routeEngineId(route);
  const engineLabel = browserDictation
    ? t('audioPanel.sttBrowser')
    : (engineId && dictationEngine(engineId)?.engine.label) || t('audioPanel.unavailable');

  const [devices, setDevices] = useState<InputDevice[]>([]);
  const [device, setDevice] = useState<string | null>(loadInputDevice);
  const [level, setLevel] = useState(0);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState('');
  const running = useRef<{ stop: () => void } | null>(null);
  const run = useRef(0);

  const refresh = useCallback(() => {
    void listInputDevices().then(setDevices, () => setDevices([]));
  }, []);
  useEffect(() => {
    refresh();
    const media = navigator.mediaDevices;
    media?.addEventListener?.('devicechange', refresh);
    return () => media?.removeEventListener?.('devicechange', refresh);
  }, [refresh]);

  const stopTest = useCallback(() => {
    run.current += 1;
    running.current?.stop();
    running.current = null;
    setTesting(false);
  }, []);
  useEffect(() => stopTest, [stopTest]);

  const testMicrophone = async () => {
    if (testing) { stopTest(); return; }
    const mine = ++run.current;
    setTesting(true);
    setNotice('');
    setAudioError(null);
    try {
      const test = await startMicTest({
        onLevel: setLevel,
        onEnd: (reason) => {
          setTesting(false);
          if (reason === 'device-lost') { setAudioError('device-lost'); refresh(); }
        },
      });
      // Closed while the device was opening.
      if (run.current !== mine) { test.stop(); return; }
      running.current = test;
      if (test.fellBack) setNotice(t('audioPanel.errors.deviceFallback'));
      // Labels only exist once the microphone was allowed.
      refresh();
    } catch (error) {
      if (run.current !== mine) return;
      setTesting(false);
      if (error instanceof MicCutError) { setNotice(t('audioPanel.micIsCut')); return; }
      setAudioError(captureErrorCode(error) === 'not-allowed' ? 'denied' : 'capture');
    }
  };

  const testOutput = () => {
    setNotice('');
    setAudioError(null);
    const outcome = speak(t('audioPanel.testSentence'));
    if (outcome === 'cut') setNotice(t('audioPanel.voiceIsCut'));
    if (outcome === 'unavailable') setNotice(t('audioPanel.outputUnavailable'));
  };

  const selected = devices.find((d) => d.id === device);
  const deviceName = browserDictation
    ? t('audioPanel.systemDefault')
    : selected?.label || (device ? t('audioPanel.deviceMissing') : t('audioPanel.systemDefault'));
  const status = audioStatus(state, recording, responding);
  const error = state.error === null ? '' : t(`audioPanel.errors.${state.error === 'device-fallback' ? 'deviceFallback'
    : state.error === 'device-lost' ? 'deviceLost' : state.error}`);

  return (
    <div className="space-y-4 pt-2">
      <p role="status" aria-live="polite" data-audio-status={status} className="font-medium">
        {t(`audioPanel.status.${status}`)}
        {state.micCut && <span className="text-destructive">{` · ${t('audioPanel.micCutStatus')}`}</span>}
        {state.voiceCut && <span className="text-destructive">{` · ${t('audioPanel.voiceCutStatus')}`}</span>}
      </p>
      {(error || notice) && <p role="alert" className="text-destructive">{notice || error}</p>}

      <dl className="space-y-1">
        <Row label={t('audioPanel.input')} value={state.micCut ? t('audioPanel.micCutStatus') : deviceName} />
        <Row label={t('audioPanel.output')} value={t('audioPanel.systemOutput')} />
      </dl>

      <div
        role="meter"
        aria-label={t('audioPanel.meter')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(level * 100)}
        className="h-2 overflow-hidden rounded-full bg-foreground/[0.08]"
      >
        <div className="h-full origin-left bg-primary" style={{ transform: `scaleX(${level})` }} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" data-mic-test="" onClick={() => void testMicrophone()} disabled={state.micCut}>
          {testing ? t('audioPanel.stopTest') : t('audioPanel.testMic')}
        </Button>
        <Button variant="outline" size="sm" data-output-test="" onClick={testOutput} disabled={state.voiceCut || !canSpeak()}>
          {t('audioPanel.testOutput')}
        </Button>
      </div>
      <p className="text-muted-foreground">{t('audioPanel.testPrivacy')}</p>

      <div className="flex flex-wrap gap-2">
        <Button
          variant={state.micCut ? 'destructive' : 'secondary'}
          size="sm"
          data-cut-mic=""
          aria-pressed={state.micCut}
          onClick={() => { if (!state.micCut) stopTest(); setMicCut(!state.micCut); }}
        >
          {state.micCut ? <MicOff className="mr-1.5 size-3.5" /> : <Mic className="mr-1.5 size-3.5" />}
          {state.micCut ? t('audioPanel.restoreMic') : t('audioPanel.cutMic')}
        </Button>
        <Button
          variant={state.voiceCut ? 'destructive' : 'secondary'}
          size="sm"
          data-cut-voice=""
          aria-pressed={state.voiceCut}
          onClick={() => { if (!state.voiceCut) stopSpeaking(); setVoiceCut(!state.voiceCut); }}
        >
          {state.voiceCut ? <VolumeX className="mr-1.5 size-3.5" /> : <Volume2 className="mr-1.5 size-3.5" />}
          {state.voiceCut ? t('audioPanel.restoreVoice') : t('audioPanel.cutVoice')}
        </Button>
      </div>

      <section>
        <h4 className="font-semibold">{t('audioPanel.latencies')}</h4>
        <dl className="mt-1 space-y-1">
          {LATENCY_KEYS.map((key) => (
            <Row
              key={key}
              label={t(`audioPanel.latency.${key}`)}
              value={state.latencies[key] === null ? t('audioPanel.unavailable') : t('audioPanel.milliseconds', { value: String(state.latencies[key]) })}
            />
          ))}
        </dl>
      </section>

      <details>
        <summary className="cursor-pointer font-semibold">{t('audioPanel.advanced')}</summary>
        <div className="mt-2 space-y-3">
          <label className="block">
            <span className="block text-muted-foreground">{t('audioPanel.inputDevice')}</span>
            <select
              data-input-device=""
              className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5"
              value={browserDictation ? '' : device ?? ''}
              disabled={browserDictation}
              onChange={(event) => {
                const next = event.target.value || null;
                stopTest();
                saveInputDevice(next);
                setDevice(next);
              }}
            >
              <option value="">{t('audioPanel.systemDefault')}</option>
              {device && !selected && <option value={device}>{t('audioPanel.deviceMissing')}</option>}
              {devices.filter((d) => d.id !== 'default').map((d, index) => (
                <option key={d.id} value={d.id}>{d.label || t('audioPanel.unnamedDevice', { number: String(index + 1) })}</option>
              ))}
            </select>
          </label>
          {browserDictation && <p className="text-muted-foreground">{t('audioPanel.browserDeviceNote')}</p>}
          <dl className="space-y-1">
            <Row label={t('audioPanel.stt')} value={engineLabel} />
            <Row label={t('audioPanel.tts')} value={canSpeak() ? t('audioPanel.ttsSystem', { language: regionalTag() }) : t('audioPanel.unavailable')} />
            {gptLive && <Row label={'GPT-Live'} value={t('audioPanel.gptLiveVoice')} />}{/* i18n-exempt: product name */}
          </dl>
          <Button
            variant="ghost"
            size="sm"
            data-dictation-settings=""
            onClick={() => { onLeave(); openSettingsFromAnywhere({ category: 'interface', tab: 'voice' }); }}
          >
            {t('audioPanel.dictationSettings')}
          </Button>
        </div>
      </details>
    </div>
  );
}
