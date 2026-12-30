/** The areas of the system API this package asks for (`timon.system` in package.json). Types only: nothing of the daemon is bundled. */
import type { PluginContext } from '../../../orchestrator/src/plugins/context.js';
import type { SystemApi } from '../../../orchestrator/src/system-api/index.js';

export type Timon = Pick<SystemApi, 'agents' | 'data-sources' | 'documents' | 'events' | 'identity' | 'kit' | 'secrets'>;

export type Context = Pick<PluginContext, 'realtime' | 'router' | 'sql' | 'user'> & { timon: Timon };
