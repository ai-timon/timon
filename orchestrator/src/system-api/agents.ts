/** System area `agents`: the names and configurations of the agents. */
import { existsSync } from 'node:fs';
import { canonicalAgentName, loadConfig } from '../agent-config.js';
import { isValidAgentName, normalizeAgentName } from '../agent-name.js';
import { agentDir } from '../paths.js';

export function open() {
  return {
    canonicalAgentName,
    isValidAgentName,
    normalizeAgentName,
    loadConfig,
    exists: (name: string): boolean => existsSync(agentDir(name)),
  };
}
