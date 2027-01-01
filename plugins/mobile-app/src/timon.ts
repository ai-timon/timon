/** The areas of the system API this package asks for (`timon.system` in package.json). Types only: nothing of the daemon is bundled. */
import type { PluginContext, SystemApi } from '../../../packages/sdk/system/index.js';

export type Timon = Pick<SystemApi, 'identity' | 'kit' | 'missions' | 'workers'>;
/** `fetch`: always there, `http:outbound` is among the permissions of the manifest. */
export type Context = PluginContext & { timon: Timon; fetch: typeof globalThis.fetch };

/** Set once, by `apply`, before anything of this package runs. */
export let timon: Timon;

export function useTimon(api: Timon): void {
  timon = api;
}
