/** What the tab reads and asks, through this package's own routes (`screen-routes.ts`). */
import { PLUGIN } from './scope.js';

export type Via = 'shared' | 'tailscale' | 'cloudflare';

/** `elsewhere`: paired through a relay that is not the one in use, so it reaches nothing. */
export type Phone = { id: string; name: string; device: string; created: number; confirmed: boolean; terminal: boolean; mine: boolean; elsewhere: boolean };
/** Signed in with the server's address: seen only while it calls. `code`: the number its own settings show. */
export type DirectPhone = { id: string; name?: string; model?: string; code?: string; seen: number; terminal?: boolean; online?: boolean };

export type Pairing =
  | { step: 'idle' | 'busy' | 'done' }
  | { step: 'scan'; until: number }
  | { step: 'digits' | 'checked' | 'redeeming'; name: string; left: number }
  | { step: string; name?: string; left?: number; until?: number };

export type State = {
  on: boolean;
  via: Via;
  origin: string | null;
  sharedRelay: string | null;
  /** A relay already set up on the person's Cloudflare account: choosing it again is enough. */
  cloudflareReady: boolean;
  pending: { origin: string; since: number } | null;
  administers: boolean;
  /** Whether this page is signed in at this computer itself: Timon connects a new device from there only. */
  here: boolean;
  cloudflareTokenUrl: string;
  relay: { enabled: boolean; connected: boolean; problem: string | null; since: number | null; machine: string | null };
  phones: Phone[];
  directPhones: DirectPhone[];
  pairing: Pairing;
};

export type Sent = { at: number; ok: boolean; code?: string };
export type PushStatus = { devices: { id: string; registeredAt: number; access?: string; last?: Sent }[]; last: Sent | null };
export type PhonePlugin = { id: string; label: string; enabled: boolean };
export type CloudflareAccount = { id: string; name: string };

/** `code`: the daemon's machine-readable reason, turned into words by `explain`. */
export class CallError extends Error {
  constructor(readonly code: string) { super(code); }
}

export function codeOf(error: unknown): string {
  return error instanceof CallError ? error.code : 'unreachable';
}

export async function call<T = unknown>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/ui/plugins/${PLUGIN}${path}`, {
    method, cache: 'no-store',
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null) as { error?: unknown } | null;
  if (!response.ok) throw new CallError(typeof data?.error === 'string' ? data.error : `http_${response.status}`);
  return data as T;
}

const PAIRING_STEPS = new Set(['scan', 'digits', 'checked', 'redeeming']);

export function isPairing(pairing: Pairing): boolean {
  return PAIRING_STEPS.has(pairing.step);
}

/** Runs now, then at a steady pace while the page is on screen. */
export function every(ms: number, run: () => void): () => void {
  run();
  const visible = () => { if (!document.hidden) run(); };
  const timer = setInterval(visible, ms);
  document.addEventListener('visibilitychange', visible);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
}
