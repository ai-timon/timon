/** System area `agents`: the names and configurations of the agents, and which of them a caller may use. */
import { existsSync } from 'node:fs';
import { listAgents, patchAgentConfig } from '../agent.js';
import { canonicalAgentName, loadConfig } from '../agent-config.js';
import { isValidAgentName, normalizeAgentName } from '../agent-name.js';
import { mainAgentName } from '../main-agent.js';
import { agentDir } from '../paths.js';
import { readSkillsAllowedTools } from '../skills.js';
import { agentProjectAccess } from '../users/agent-access.js';

export function open() {
  return {
    canonicalAgentName,
    isValidAgentName,
    normalizeAgentName,
    loadConfig,
    /** Writes some fields of an agent's configuration, with the checks and the respawn of its own route. */
    patchConfig: patchAgentConfig,
    exists: (name: string): boolean => existsSync(agentDir(name)),
    names: (): string[] => listAgents().map((agent) => agent.name),
    /** The cross-project orchestrator, whatever the person called it. */
    mainAgentName,
    /** What project sharing leaves a caller on an agent; `null` when nothing restricts it. */
    projectAccess: agentProjectAccess,
    /** The tools these skills pre-authorise for the agent that holds them. */
    readSkillsAllowedTools,
  };
}
