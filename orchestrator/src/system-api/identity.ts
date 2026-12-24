/** System area `identity`: who is behind a request, and what they may do. */
import { isPersonAuth, rejectIfDenied, rejectUnlessAny, requestHasPermission, requireAuth, viewerFromRequest } from '../users/identity.js';

export function open() {
  return { isPersonAuth, rejectIfDenied, rejectUnlessAny, requestHasPermission, requireAuth, viewerFromRequest };
}
