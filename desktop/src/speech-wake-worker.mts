/**
 * Utility process of the Live wake-word detector (`speech-wake.ts`). A
 * process of its own, like the dictation's: a crash of the native addon ends
 * this process only, and the call falls back on the name in the dictation.
 */
import { createWakeHandler, type WakeOutput } from './speech-wake-session.js';
import { sherpaSpotter } from './speech-wake-sherpa.js';

const port = process.parentPort;

function send(message: WakeOutput): void {
  port.postMessage(message);
}

const handle = createWakeHandler({ makeSpotter: sherpaSpotter, send });
port.on('message', (event) => handle(event.data));
