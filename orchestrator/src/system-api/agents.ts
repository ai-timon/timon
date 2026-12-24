/** System area `agents`: the names and configurations of the agents, and showing a file of theirs on a desktop. */
import { existsSync } from 'node:fs';
import { canonicalAgentName, loadConfig } from '../agent-config.js';
import { isValidAgentName, normalizeAgentName } from '../agent-name.js';
import { normalizeAgentNameParam } from '../agent-name-param.js';
import { RevealUnavailableError, revealAgentPath } from '../files.js';
import { agentDir } from '../paths.js';

export function open() {
  return {
    canonicalAgentName,
    isValidAgentName,
    normalizeAgentName,
    normalizeAgentNameParam,
    revealAgentPath,
    RevealUnavailableError,
    loadConfig,
    exists: (name: string): boolean => existsSync(agentDir(name)),
  };
}
