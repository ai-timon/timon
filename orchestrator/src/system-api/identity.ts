/** System area `identity`: who is behind a request, and what they may do. */
import { reauthenticate } from '../plugins-bundled/http/auth.js';
import { delegationRefusal } from '../delegation-guard.js';
import { auditRequest } from '../users/audit-actor.js';
import { isMissionToken } from '../users/conversion-mission.js';
import { trackDeviceConnection } from '../users/device-connections.js';
import { forbidden, isPersonAuth, rejectIfDenied, rejectUnlessAny, requestHasPermission, requireAuth, viewerFromRequest } from '../users/identity.js';
import { trackLiveConnection } from '../users/live-connections.js';
import { rejectOverride, spawnWideningDenied } from '../users/privileged-overrides.js';

export function open() {
  return {
    forbidden, isPersonAuth, rejectIfDenied, rejectUnlessAny, requestHasPermission, requireAuth, viewerFromRequest,
    auditRequest,
    /** Whether a mission speaks, for a gesture kept to people; and the logged refusal of a write beyond the caller's rights. */
    isMissionToken, rejectOverride,
    /** Whether an agent may hand work to another, and whether that work would hold more than its author. */
    delegationRefusal, spawnWideningDenied,
    /** For a connection that outlives its request: who it is now, and closing it when its access or its device goes. */
    reauthenticate, trackDeviceConnection, trackLiveConnection,
  };
}
