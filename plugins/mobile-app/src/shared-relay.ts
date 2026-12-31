/**
 * The relay Timon runs for everyone. Whoever runs Timon's servers changes it with
 * `scripts/shared-relay.mjs`, which also keeps `timon.http.hosts` of package.json
 * in step (a test compares the two).
 *
 * - `open`: while false, the tab shows this relay as coming and nothing calls it.
 * - `origin`: a new address disconnects every phone paired through the former one.
 */
import relay from './shared-relay.json' with { type: 'json' };

export const SHARED_RELAY: { origin: string; open: boolean } = relay;
