/** System area `notifications`: the notification centre, and the push that follows it. */
import { createNotification } from '../notifications.js';

export function open() {
  return { create: createNotification };
}
