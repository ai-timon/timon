/**
 * System area `kit`: the libraries and helpers a package would otherwise carry
 * a copy of. One zod for all: what a package refuses reads like the rest.
 */
import type { z } from 'zod';
import type { ApiErrorBody } from '../src/contract/api-error.js';

/** What `timon.kit` holds. */
export interface SystemKit {
  z: typeof z;
  /** `res.status(404).json(apiError('mission_not_found', 'mission not found'))`. */
  apiError: (code: string, message: string, params?: Record<string, unknown>) => ApiErrorBody;
  /** Whether a module of the product runs now, a package under its former id: off and removed read the same. */
  moduleActive: (id: string) => boolean;
}
