/**
 * System area `push`: the devices subscribed to Web Push, what was delivered to
 * them, and the sender. The VAPID private key stays behind `send`: nothing here
 * returns it.
 */
import type { NotificationRow, PushSubscriptionRow } from './rows.js';
import type { PushFanoutResult } from './shared.js';

/** What the `web-push` package plugs behind the notification centre. */
export type PushSink = {
  notify: (n: NotificationRow, opts: {
    permissionId: string | null;
  }) => Promise<PushFanoutResult>;
  /** Closes on the devices the system notification matching this row. */
  closeFor: (n: Pick<NotificationRow, 'id' | 'anchor'>) => Promise<void>;
  /** Same, when only the anchor is known (the row is already dismissed). */
  closeForAnchor: (anchor: string) => Promise<void>;
};

/** What `timon.push` holds. */
export interface SystemPush {
  isConfigured: () => boolean;
  /** Public key served to the browser for `pushManager.subscribe()`. */
  publicKey: () => string | null;
  /** One message to one device; rejects with the push service's `statusCode`. */
  send: (subscription: {
    endpoint: string;
    p256dh: string;
    auth: string;
  }, payload: unknown) => Promise<void>;
  /** Receives every notification the centre creates, until the package unloads. */
  registerSink: (sink: PushSink) => void;
  /** The machine of the fleet a relayed card came from, or `null`. */
  relayedMachineId: (source: string | null | undefined) => string | null;
  listSubscriptions: () => PushSubscriptionRow[];
  findSubscription: (endpoint: string) => PushSubscriptionRow | undefined;
  saveSubscription: (row: {
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    deviceLabel?: string | null;
  }) => PushSubscriptionRow;
  deleteSubscription: (id: string) => boolean;
  deleteSubscriptionByEndpoint: (endpoint: string) => boolean;
  setSubscriptionError: (id: string, error: string | null) => void;
  wasDelivered: (notificationId: string, subscriptionId: string) => boolean;
  recordDelivery: (notificationId: string, subscriptionId: string, status: 'failed' | 'sent' | 'gone', error?: string | null | undefined) => void;
}
