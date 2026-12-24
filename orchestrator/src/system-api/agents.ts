/** System area `agents`: the names and configurations of the agents. */
import { existsSync } from 'node:fs';
import { getAgent } from '../agent.js';
import { canonicalAgentName, loadConfig } from '../agent-config.js';
import { isValidAgentName, normalizeAgentName } from '../agent-name.js';
import { normalizeAgentNameParam } from '../agent-name-param.js';
import { delegatingAgent } from '../delegation-guard.js';
import { agentDir } from '../paths.js';
import { promptRewriteRefusal, rejectOverride } from '../users/privileged-overrides.js';
import { recordWriteOrigin } from '../write-origin.js';

export function open() {
  return {
    canonicalAgentName,
    isValidAgentName,
    normalizeAgentName,
    loadConfig,
    exists: (name: string): boolean => existsSync(agentDir(name)),
    getAgent,
    /** For the routes of an agent: `:name` read in one form, and who writes kept for the events the write causes. */
    normalizeAgentNameParam, recordWriteOrigin,
    /** The agent whose mission calls, `null` for a person. */
    delegatingAgent,
    /** Whether a mission may rewrite the prompt of this agent, and the refusal with its trace. */
    promptRewriteRefusal, rejectOverride,
  };
}
