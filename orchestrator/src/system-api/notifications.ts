/** System area `notifications`: the notification centre, and the push that follows it. */
import { daemonMessage } from '../daemon-message.js';
import { createNotification } from '../notifications.js';

export function open() {
  return {
    /** `null` when the centre is switched off. */
    create: createNotification,
    /** The code of a notification's text, for the webview to translate. */
    daemonMessage,
  };
}
