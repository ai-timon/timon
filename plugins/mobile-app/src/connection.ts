/**
 * The switch and the connection of the Mobile app tab: whether phones may reach
 * this computer, and which way. One bridge at a time serves the relay chosen;
 * over Tailscale the phone calls the daemon itself and there is no bridge.
 */
import { createCloudflare, relayHost } from './host/cloudflare.js';
import { createBridge, loadIdentity, setIdentityAside, type Bridge } from './host/bridge.js';
import { SHARED_RELAY } from './shared-relay.js';
import type { Context } from './timon.js';

/** `shared`: the relay Timon runs. `cloudflare`: one Timon set up on the person's account. `tailscale`: none. */
export type Via = 'shared' | 'tailscale' | 'cloudflare';

/**
 * `cloudflare`: the relay set up on the person's account, to come back to it without setting it up again.
 * `unseen`: they left before it ever answered, so coming back waits for it first.
 */
type Choice = { on: boolean; via: Via; origin: string | null; cloudflare?: string | null; unseen?: boolean };
type Pending = { origin: string; since: number };

export type Change = { on?: boolean | undefined; via?: Via | undefined };

const CHOICE = 'connection';
const PENDING = 'cloudflarePending';
/** A new workers.dev address takes a few minutes to exist everywhere. */
const ONLINE_POLL_MS = 10_000;
/** How long a resolver asked too early remembers that an address does not exist. */
const FORGOTTEN_MS = 31 * 60_000;
/** Problems of the vault, not of the relay: only reading the identity again can end them. */
const VAULT_PROBLEMS = new Set<string | null>(['identity_unreadable', 'setup_required']);
const VAULT_POLL_MS = 60_000;

export class Refusal extends Error {
  constructor(readonly code: string) { super(code); }
}

export type Connection = Awaited<ReturnType<typeof createConnection>>;

const isPolicyError = (error: unknown): boolean => error instanceof Error && error.name === 'PluginPolicyError';

export type ConnectionOptions = {
  /** A phone lost its access through the relay, whatever took it away. */
  onForget?: (owner: string, device: string) => void;
  /** Tests only: the relay Timon runs, whether an address is published, and the pace of the waits. */
  shared?: string | null;
  dns?: (host: string) => Promise<boolean>;
  pollMs?: number;
  vaultMs?: number;
};

export async function createConnection(ctx: Context, port: number, { onForget = () => {}, shared = SHARED_RELAY.open ? SHARED_RELAY.origin : null, dns, pollMs = ONLINE_POLL_MS, vaultMs = VAULT_POLL_MS }: ConnectionOptions = {}) {
  const { kv, secrets } = ctx.storage;
  const store = { get: (key: string) => kv.get(key), set: (key: string, value: unknown) => kv.set(key, value) };
  // The relay of the wait below, refused by Timon's own policy: waiting longer changes nothing.
  let denied = false;
  const cloudflare = createCloudflare({
    ...(dns && { dns }),
    fetch: async (url, init) => {
      const toRelay = new URL(url).hostname !== 'api.cloudflare.com';
      try {
        const response = await ctx.fetch(url, init);
        if (toRelay) denied = false;
        return response;
      } catch (error) {
        if (toRelay) denied = isPolicyError(error);
        throw error;
      }
    },
  });

  let choice: Choice = (await kv.get<Choice>(CHOICE)) ?? { on: false, via: shared ? 'shared' : 'tailscale', origin: null };
  // Its address comes from this build, never from what an earlier one saved.
  if (choice.via === 'shared') choice = { ...choice, origin: shared };
  let pending: Pending | null = (await kv.get<Pending | null>(PENDING)) ?? null;
  let closed = false;

  const make = (): Bridge => createBridge({
    fetch: (input, init) => ctx.fetch(input, init), store, secrets, port, relay: choice.origin ?? '', onForget,
    log: { info: (message) => ctx.log.info(message), warn: (message) => ctx.log.warn(message) },
  });
  let bridge = make();
  await bridge.init();
  /** Turned on, but the bridge never heard of it: the vault was closed, or Timon stopped in between. */
  const resume = async (): Promise<void> => {
    const { enabled, problem } = bridge.state();
    if (choice.on && choice.origin && !pending && !enabled && (!problem || problem === 'relay_changed')) await bridge.setEnabled(true);
  };
  await resume().catch((error: unknown) => { ctx.log.warn(`[mobile-app] access not resumed: ${error instanceof Error ? error.message : 'failed'}`); });

  // Two tabs, or a tab and the Cloudflare wait, must not rebuild the bridge at once.
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const next = turn.then(run);
    turn = next.catch(() => undefined);
    return next;
  };

  const save = async (next: Choice): Promise<void> => { await kv.set(CHOICE, next); choice = next; };
  const setPending = async (next: Pending | null): Promise<void> => { await kv.set(PENDING, next); pending = next; };
  const remake = async (): Promise<void> => {
    bridge.close();
    bridge = make();
    if (closed) bridge.close(); // The package was stopped while this waited for its turn.
    await bridge.init();
  };

  /** The relay `via` goes through; null when it needs none, or when it is not known yet. `asked`: a relay just set up. */
  const originOf = (via: Via, asked: string | undefined): string | null => {
    if (via === 'tailscale') return null;
    if (via === 'shared') return shared;
    return asked ?? (choice.via === via ? choice.origin : choice.cloudflare ?? null);
  };

  const apply = async (change: Change & { origin?: string }): Promise<void> => {
    const via = change.via ?? choice.via;
    const on = change.on ?? choice.on;
    const origin = originOf(via, change.origin);
    if (via === 'shared' && on && !origin) throw new Refusal('relay_missing');
    const moved = origin !== bridge.state().relay;
    // Even when the bridge is already off: with the vault closed it never started, and its consent is still there.
    if (!on || moved) await bridge.setEnabled(false);
    const left = pending && via !== 'cloudflare' ? pending.origin : null;
    const back = choice.unseen === true && via === 'cloudflare' && choice.via !== 'cloudflare' && !change.origin;
    if (back && origin) await setPending({ origin, since: Date.now() });
    else if (pending && (via !== 'cloudflare' || pending.origin !== origin)) await setPending(null);
    // Off, the wait only pauses: asked too early, the computer would remember that the address does not exist.
    else if (pending && on && !choice.on) await setPending({ ...pending, since: Date.now() });
    await save({
      on, via, origin,
      cloudflare: left ?? (via === 'cloudflare' && !pending ? origin : choice.cloudflare ?? null),
      unseen: left !== null || (choice.unseen === true && !change.origin),
    });
    if (moved) await remake();
    try {
      if (on && origin && !pending && !bridge.state().enabled) await bridge.setEnabled(true);
    } finally {
      // Also when the vault refused: the choice is saved, and comes true once it opens.
      void watch();
      void heal();
    }
  };

  /** The relay was just published: the host waits by itself, with the page closed or after a restart. */
  let watching = false;
  async function watch(): Promise<void> {
    if (watching) return;
    watching = true;
    let told = '';
    while (!closed && pending && choice.on) {
      const { origin } = pending;
      try {
        if (await cloudflare.online(origin, Date.now() - pending.since > FORGOTTEN_MS)) {
          await inTurn(async () => {
            if (closed || pending?.origin !== origin || !choice.on || choice.origin !== origin) return;
            await bridge.setEnabled(true);
            bridge.retry(); // Set up again at the same address: it was between two attempts.
            await setPending(null);
            await save({ ...choice, cloudflare: origin, unseen: false });
            ctx.log.info('[mobile-app] own relay online, access on');
          });
        }
      } catch (error) {
        // A closed vault for instance: it may open again, so the wait goes on.
        const reason = error instanceof Error ? error.message : 'failed';
        if (reason !== told) ctx.log.warn(`[mobile-app] waiting for the relay: ${reason}`);
        told = reason;
      }
      if (pending) await new Promise((resolve) => { setTimeout(resolve, pollMs).unref(); });
    }
    watching = false;
  }
  void watch();

  /** The vault may open long after Timon started: access then comes back with the page closed. */
  let healing = false;
  async function heal(): Promise<void> {
    if (healing) return;
    healing = true;
    const locked = (): boolean => !closed && choice.on && choice.origin !== null && VAULT_PROBLEMS.has(bridge.state().problem);
    while (locked()) {
      await new Promise((resolve) => { setTimeout(resolve, vaultMs).unref(); });
      try {
        await inTurn(async () => {
          if (!locked() || !await loadIdentity(store, secrets).then(() => true, () => false)) return;
          await remake();
          await resume();
          void watch();
          ctx.log.info('[mobile-app] the vault opened, access taken up again');
        });
      } catch (error) {
        ctx.log.warn(`[mobile-app] access not resumed: ${error instanceof Error ? error.message : 'failed'}`);
      }
    }
    healing = false;
  }
  void heal();

  /** Phones paired through the relay in use would lose it: they know that address only. */
  const leaves = (origin: string): boolean => choice.origin !== null && origin !== choice.origin
    && bridge.state().phones.some(({ relay }) => relay === null || relay === choice.origin);

  return {
    get bridge(): Bridge { return bridge; },
    view: () => ({ on: choice.on, via: choice.via, origin: choice.origin, sharedRelay: shared, cloudflareReady: !!choice.cloudflare, pending }),
    /** What stops the wait for a new relay; null while there is nothing but time to wait for. */
    waitProblem: (): 'relay_denied' | null => (pending && denied ? 'relay_denied' : null),
    change: (change: Change): Promise<void> => inTurn(() => apply(change)),
    /** The identity cannot be read any more: the person starts over with a new one, and pairs the phones again. */
    repair: () => inTurn(async () => {
      if (bridge.state().problem !== 'identity_unreadable') throw new Refusal('repair_not_needed');
      await setPending(null);
      await save({ ...choice, cloudflare: null, unseen: false }); // That relay only knows the former identity.
      await setIdentityAside(store, secrets);
      ctx.log.warn('[mobile-app] unreadable identity set aside at the person’s request');
      await remake();
      if (choice.on && choice.origin) await bridge.setEnabled(true);
    }),
    /** After a vault that did not answer, reads the identity again, without touching it. Then takes up what was asked. */
    retry: () => inTurn(async () => {
      if (VAULT_PROBLEMS.has(bridge.state().problem)) await remake();
      if (bridge.state().enabled) bridge.retry();
      else await resume();
      void watch();
      void heal();
    }),
    accounts: (token: string) => cloudflare.accounts(token),
    /** `move`: the person knows that the phones of the relay in use will not follow. */
    install: async (token: string, account: string, move: boolean): Promise<void> => {
      if (!bridge.state().machine) await inTurn(async () => { await remake(); await resume(); });
      const { machine, problem } = bridge.state();
      if (!machine) throw new Refusal(problem ?? 'identity_unreadable');
      const { origin } = await cloudflare.install(token, account, machine, (address) => {
        if (!move && leaves(address)) throw new Refusal('relay_moves');
      });
      if (!relayHost(origin)) throw new Refusal('relay_invalid');
      await inTurn(async () => {
        await setPending({ origin, since: Date.now() });
        await apply({ on: true, via: 'cloudflare', origin });
      });
    },
    close: () => { closed = true; bridge.close(); },
  };
}
