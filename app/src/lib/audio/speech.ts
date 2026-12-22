import { regionalTag } from '@/lib/intl';

import { endLatency, getAudioState, setAudioError, setPlaying, startLatency, subscribeAudio } from './audio-state';
import { applyVoice } from './preferences';

/**
 * Timon reading aloud with the system's own speech synthesis. It always plays
 * on the system's output: the API offers no other. A voice cut stops what plays
 * and refuses what comes; the microphone is not concerned.
 */

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export type SpeakOutcome = 'started' | 'cut' | 'unavailable';

let watching = false;

export function speak(text: string, onDone: () => void = () => {}): SpeakOutcome {
  if (!canSpeak()) {
    setAudioError('output');
    return 'unavailable';
  }
  if (getAudioState().voiceCut) return 'cut';
  const synth = window.speechSynthesis;
  if (!watching) {
    watching = true;
    subscribeAudio(() => { if (getAudioState().voiceCut) synth.cancel(); });
  }
  const utterance = new SpeechSynthesisUtterance(text);
  // A voice is picked by language and region: `fr` alone may get any French voice.
  utterance.lang = regionalTag();
  applyVoice(utterance, synth.getVoices());
  utterance.onstart = () => {
    endLatency('playbackStart', 'speech');
    setPlaying(true);
  };
  const done = () => {
    setPlaying(false);
    onDone();
  };
  utterance.onend = done;
  utterance.onerror = (event) => {
    // `canceled` and `interrupted` are our own stop.
    if (event.error !== 'canceled' && event.error !== 'interrupted') setAudioError('output');
    done();
  };
  synth.cancel();
  startLatency('playbackStart', 'speech');
  synth.speak(utterance);
  return 'started';
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
