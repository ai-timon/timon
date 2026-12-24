/** System area `identity`: who is behind a request, and what they may do. */
import { reauthenticate } from '../plugins-bundled/http/auth.js';
import { auditRequest } from '../users/audit-actor.js';
import { trackDeviceConnection } from '../users/device-connections.js';
import { forbidden, isPersonAuth, rejectIfDenied, rejectUnlessAny, requestHasPermission, requireAuth, viewerFromRequest } from '../users/identity.js';
import { trackLiveConnection } from '../users/live-connections.js';

export function open() {
  return {
    forbidden, isPersonAuth, rejectIfDenied, rejectUnlessAny, requestHasPermission, requireAuth, viewerFromRequest,
    auditRequest,
    /** For a connection that outlives its request: who it is now, and closing it when its access or its device goes. */
    reauthenticate, trackDeviceConnection, trackLiveConnection,
  };
}
