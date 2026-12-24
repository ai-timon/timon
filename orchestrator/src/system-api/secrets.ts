/** System area `secrets`: writing to the vault. No function here reads a value back. */
import { vaultEnabled } from '../secrets/availability.js';
import { createSecret, deleteSecret } from '../secrets/store.js';

export function open() {
  return { vaultEnabled, createSecret, deleteSecret };
}
