/** The areas of the system API this package asks for (`timon.system` in package.json). Types only: nothing of the daemon is bundled. */
import type { PluginContext, SystemApi } from '../../../packages/sdk/system/index.js';

export type Timon = Pick<SystemApi, 'host' | 'identity' | 'kit'>;

export type Context = Pick<PluginContext, 'router' | 'effect'> & { timon: Timon };
