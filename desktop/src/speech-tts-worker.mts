/**
 * Utility process entry of the local voice. A process of its own, like the
 * dictation's (`speech-worker.mts`): a crash of the native addon ends this
 * process alone, and saying a sentence never holds up hearing one.
 */
import type { TtsOutput } from './speech-tts-protocol.js';
import { createTtsHandler } from './speech-tts-session.js';
import { sherpaSynthesizer } from './speech-tts-sherpa.js';

const port = process.parentPort;

const handle = createTtsHandler({ makeSynthesizer: sherpaSynthesizer, send: (message: TtsOutput) => port.postMessage(message) });
port.on('message', (event) => handle(event.data));
