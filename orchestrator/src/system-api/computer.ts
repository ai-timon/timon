/**
 * System area `computer`: the screen of this machine, or of a paired one, for
 * the agents a person allowed. Who may look or act, and on which computer, is
 * decided by the daemon, where the agents' settings and the shared machines
 * read it too; the desktop app keeps closed what no level opens.
 */
import { loadConfig, storedComputerUseMachine } from '../agent-config.js';
import { isAutonomousMission } from '../agent.js';
import { API_ERROR_CODE } from '../api-error.js';
import {
  commandTimeout, isComputerCommand, isGuardedComputerCommand, journalArgs, parseGuardedComputerCommand, preparedAction, reducedArgs, SCHEMAS,
} from '../computer-use/commands.js';
import {
  announceHost, completeCommand, dispatchToHost, getHost, HOST_POLL_MAX_S, listHosts, machineDisplayName, nextCommand,
} from '../computer-use/hosts.js';
import { COMPUTER_SECRET_APPS, isReadingCommand, storedComputerUse, type ComputerUseLevel } from '../computer-use/level.js';
import { COMPUTER_USE_PROPOSAL_KIND, proposeComputerUse, registerComputerUseProposalKind } from '../computer-use/proposals.js';
import { setTimonAccess, timonAccess, timonAccessBody } from '../computer-use/timon-access.js';
import { appOfResult, readThumbnail, saveThumbnail, withoutThumbData } from '../computer-use/thumbs.js';
import type { ComputerUseApp } from '../computer-use-mode.js';
import { config } from '../config/load.js';
import { dbApi, type MissionRow } from '../db.js';
import { callNativeComputer, computerErrorBody, isDesktopMissing, NativeComputerError, timonPageMessage } from '../native-computer-provider.js';
import { requestPermission } from '../permissions.js';
import { unregisterProposalKind } from '../plugins-bundled/settings/layout-proposals.js';
import { scopedDb } from '../users/scoped-db.js';
import type { z } from 'zod';
import type { SystemScope } from './index.js';

export type { ComputerActionRule } from '../config/schema.js';
export type { ComputerCommand } from '../computer-use/commands.js';
export type { ComputerActor } from '../native-computer-provider.js';
export type PreparedAction = z.infer<typeof preparedAction>;

/** What an agent may touch, handed to the desktop with every command: the whole computer, minus the applications that hold secrets. */
export type AgentScope = { allowedApps: ComputerUseApp[]; mode: 'foreground'; allApps: true; excludedApps: string[] };

/** What a mission's agent may do with a screen, and which computer it drives; `null` when it may not, or when its config cannot be read. */
function accessOf(mission: MissionRow): { level: Exclude<ComputerUseLevel, 'off'>; scope: AgentScope; machine: string | null } | null {
  try {
    const agent = loadConfig(mission.agent_name);
    const level = storedComputerUse(agent);
    if (level === 'off') return null;
    return {
      level,
      // A shared computer still applies its own list and modes to it (machines/computer-host.ts).
      scope: { allowedApps: [], mode: 'foreground', allApps: true, excludedApps: [...COMPUTER_SECRET_APPS] },
      machine: storedComputerUseMachine(agent),
    };
  } catch {
    return null;
  }
}

export function open({ ctx }: SystemScope) {
  return {
    /** The closed list of commands, which of them only look, and what the journal keeps of each. */
    SCHEMAS, commandTimeout, isComputerCommand, isGuardedComputerCommand, isReadingCommand, journalArgs, parseGuardedComputerCommand, preparedAction, reducedArgs,
    /** The desktop of this machine. */
    callNativeComputer, computerErrorBody, isDesktopMissing, NativeComputerError, timonPageMessage,
    /** The paired machines that share theirs, and the commands waiting for each. */
    API_ERROR_CODE, HOST_POLL_MAX_S, announceHost, completeCommand, dispatchToHost, getHost, listHosts, machineDisplayName, nextCommand,
    accessOf, isAutonomousMission,
    /** The mission as this viewer sees it. */
    mission: (viewer: Parameters<typeof scopedDb>[0], id: string): MissionRow | undefined => scopedDb(viewer).getMission(id),
    /** The rules a person wrote for sensitive actions, read at each command. */
    actionRules: () => config().computerUse.actionRules,
    /** How far Timon's own windows are open to an agent. Who may write it is the route's to check. */
    timonAccess, timonAccessBody, setTimonAccess,
    /** A card in the conversation, answered by a person. */
    requestPermission,
    /** What an agent asks for, and a person grants: the card is served while the package is there. */
    registerProposalKind(): void {
      ctx.effect(() => {
        registerComputerUseProposalKind();
        return () => unregisterProposalKind(COMPUTER_USE_PROPOSAL_KIND);
      });
    },
    proposeComputerUse,
    /** The journal, and the captures its lines point to. */
    recordJournal: (entry: Parameters<typeof dbApi.recordComputerJournal>[0]) => dbApi.recordComputerJournal(entry),
    journalOfMission: (missionId: string) => dbApi.listComputerJournalOfMission(missionId),
    journalOfAgent: (agent: string, limit: number) => dbApi.listComputerJournal(agent, limit),
    appOfResult, readThumbnail, saveThumbnail, withoutThumbData,
  };
}
