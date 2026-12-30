import type { NotificationType } from '../src/contract/notifications.js';
import type { MissionRow, NotificationDismissOn, NotificationRow, TaskRow } from './rows.js';
import type { DaemonMessage, DbViewer, PushFanoutResult } from './shared.js';

export type BackendBinaryPresentation = {
  kind: 'backend-binary';
  cmd: string;
  backends: string[];
  pinned: boolean;
  installCommand: string | null;
};

/** What `timon.notifications` holds. */
export interface SystemNotifications {
  /** `null` when the centre is switched off. */
  create: (opts: {
    type: NotificationType;
    urgent?: boolean;
    title: string;
    body?: string | null;
    taskId?: string | null;
    missionId?: string | null;
    anchor?: string | null;
    /** Provenance: `plugin:<id>` when the notification comes from a third-party plugin. */
    source?: string | null;
    ownerUserId?: string | null;
    /** What closes the card by itself. */
    dismissOn?: readonly NotificationDismissOn[] | null;
    /** Epoch ms after which the expiry sweep dismisses the card. */
    expiresAt?: number | null;
    /** The code of `title` and `body` when the daemon wrote them, for the webview to translate. */
    message?: DaemonMessage | null;
    /** See `PushSink.notify`: enables the Approve / Refuse buttons on the device. */
    pushPermissionId?: string | null;
    /** Outcome of the Web Push fan-out, returned once the fan-out is over. */
    onPush?: (result: PushFanoutResult) => void;
  }) => NotificationRow | null;
  /** Closes what was said under an anchor: the reason for it is gone. */
  resolveAnchor: (anchor: string) => number;
  /** The code of a notification's text, for the webview to translate. */
  daemonMessage: (code: string, params?: Record<string, unknown>) => DaemonMessage;
  /** What one viewer reads of the centre, and of the task or the mission a card names. */
  centreOf: (viewer: DbViewer | null) => {
    getMission: (id: string) => MissionRow | undefined;
    getTask: (id: string) => TaskRow | undefined;
    listNotifications: (opts?: {
      archived?: boolean;
      limit?: number;
    }) => NotificationRow[];
    getNotification: (id: string) => NotificationRow | undefined;
    listActiveNotifications: (type?: NotificationType) => NotificationRow[];
    dismissAllNotifications: (type?: NotificationType) => number;
    countActiveNotificationsSummary: () => {
      counts: Record<NotificationType, number>;
      total: number;
    };
  };
  /** Which agent raised each card. */
  agentsOf: (rows: readonly Pick<NotificationRow, 'id' | 'mission_id' | 'task_id'>[]) => Map<string, string>;
  /** What a warning about a backend's program lets the webview say in its own language, per card. */
  presentationsOf: (rows: readonly NotificationRow[]) => (BackendBinaryPresentation | undefined)[];
  /** Dismisses one card, on the devices too; `false` when it already was. */
  dismiss: (row: NotificationRow) => boolean;
  /** Closes on the devices the system notification of a card dismissed by another way. */
  closePushFor: (n: Pick<NotificationRow, 'id' | 'anchor'>) => void;
  /** What may close a card by itself. */
  DISMISS_ON: readonly NotificationDismissOn[];
  /** Closes the cards whose reason is gone, until the package unloads; first those no answer can reach since the last start. */
  startResolver: () => void;
  /** Where the imported sounds are kept, a folder per account. */
  soundsDir: string;
}
