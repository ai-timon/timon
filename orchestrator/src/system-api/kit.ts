/**
 * System area `kit`: the libraries and helpers a package would otherwise carry
 * a copy of. One zod for all: what a package refuses reads like the rest.
 */
import { z } from 'zod';
import { apiError } from '../api-error.js';

export function open() {
  return { z, apiError };
}
