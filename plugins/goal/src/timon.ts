/** What this package asks of the daemon. Types only: nothing of it is bundled. */
import type { PluginContext, SystemApi } from '../../../packages/sdk/system/index.js';

export type Timon = Pick<SystemApi, 'events' | 'git' | 'kit' | 'missions' | 'settings'>;

export type Context = Pick<
  PluginContext,
  'caller' | 'chatCommands' | 'effect' | 'events' | 'missions' | 'models' | 'realtime' | 'router' | 'settings' | 'sql' | 'usage' | 'user'
> & { timon: Timon };
