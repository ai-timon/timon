/**
 * The system API, as a package signed by Timon sees it: the areas it names in
 * its manifest (`timon.system`) and receives as `ctx.timon`. Types only.
 *
 * This is not a part of `@timon-ai/sdk` on npm. No entry of the package reaches
 * this folder, `PLUGIN_API_VERSION` says nothing of it, and a third-party plugin
 * is never handed these areas: write one against `PluginContext`. A signed
 * package ships with the Timon it is built for, so a name may change here in
 * the commit that changes it in the daemon.
 *
 * It holds what the packages of this repository use, and nothing they do not:
 *  - an area lists the functions a package calls; a package that needs one more
 *    adds it here, in the same commit;
 *  - a row leaves out its secrets (a password's hash, a sealed token), and the
 *    adapter of the machine leaves out the keyring and the mission fence;
 *  - a function is a property (`f: (x: X) => Y`), never a method: TypeScript
 *    does not hold the arguments of a method to those of the daemon;
 *  - what the daemon's tests put in place of git or the forge is `DaemonDeps`.
 *
 * The daemon stays the reference: a test holds every area to what the daemon
 * really hands out, and another keeps the packages from importing the daemon.
 */
export type { SystemApi } from './api.js';
export type * from './request.js';
export type * from './agents.js';
export type * from './automations.js';
export type * from './backends.js';
export type * from './browser.js';
export type * from './browser-annotations.js';
export type * from './browser-recordings.js';
export type * from './chrome.js';
export type * from './code.js';
export type * from './computer.js';
export type * from './data-sources.js';
export type * from './database.js';
export type * from './documents.js';
export type * from './dreams.js';
export type * from './events.js';
export type * from './forge.js';
export type * from './git.js';
export type * from './google.js';
export type * from './host.js';
export type * from './http.js';
export type * from './identity.js';
export type * from './kanban.js';
export type * from './kit.js';
export type * from './machines.js';
export type * from './mcp.js';
export type * from './memory.js';
export type * from './missions.js';
export type * from './notifications.js';
export type * from './oauth.js';
export type * from './projects.js';
export type * from './proposals.js';
export type * from './push.js';
export type * from './resources.js';
export type * from './routines.js';
export type * from './rows.js';
export type * from './secrets.js';
export type * from './service.js';
export type * from './settings.js';
export type * from './shared.js';
export type * from './speech.js';
export type * from './telemetry.js';
export type * from './terminal.js';
export type * from './todos.js';
export type * from './triggers.js';
export type * from './upkeep.js';
export type * from './vault.js';
export type * from './voice.js';
export type * from './workers.js';
export type * from './workflows.js';

export type { ApiErrorBody } from '../src/contract/api-error.js';
export type { TriggerAction, TriggerDefinition } from '../src/contract/automation.js';
export type { BrowserAnnotationMetadata, BrowserAnnotationOrigin } from '../src/contract/browser-annotations.js';
export type { BrowserRecordingMetadata, RecordedStep } from '../src/contract/browser-recordings.js';
export type { PluginContext } from '../src/contract/context.js';
export type {
  PluginGoogle, PluginGoogleAccount, PluginGoogleConsent, PluginGoogleElicitation, PluginGoogleElicitationAnswer,
  PluginGoogleScope, PluginGoogleScopeRequest, PluginGoogleService, PluginGoogleToolCall, PluginGoogleToolResult,
} from '../src/contract/google.js';
export type { LayoutProposalStatus } from '../src/contract/layout.js';
export type { McpSummary, OAuthTokens } from '../src/contract/mcp-servers.js';
export type { NotificationType } from '../src/contract/notifications.js';
export type { TaskRole } from '../src/contract/projects.js';
export type { TaskType } from '../src/contract/tasks.js';
export type { TodoProgress, TodoUrgency } from '../src/contract/todos.js';
export type { ImageAttachment, PermissionModel } from '../src/provider/types.js';
