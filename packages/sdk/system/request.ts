/** Who is behind a request: the daemon sets it before any route of a package runs. */
import type { RequestAuth } from './shared.js';

declare global {
  namespace Express {
    interface Request {
      auth?: RequestAuth;
    }
  }
}
