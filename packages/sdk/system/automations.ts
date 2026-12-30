/**
 * System area `automations`: what every work without a person shares, however
 * it starts. Its life told to the plugins, and the rule on what an agent sets up.
 */
import type { Request } from 'express';
import type { AutomationOrigin } from '../src/contract/automation.js';
import type { MissionRow } from './rows.js';
import type { RawAutomationEvent, ScriptPin, TriggerRow } from './shared.js';

/** What `timon.automations` holds. */
export interface SystemAutomations {
  automationOriginOf: (req: Request) => AutomationOrigin;
  emitAutomationEvent: (event: RawAutomationEvent) => void;
  /** The mission of a request that runs with no safeguards, and the trace such a mission leaves. */
  bypassMission: (req: Request) => MissionRow | null;
  /** The mission's effective mode, read from the mission; no backend to resolve it against fails closed. */
  missionBypasses: (mission: MissionRow) => boolean;
  /** Tells the thread what now runs without anyone having switched it on: the only place in the conversation the user learns it. */
  traceUnattended: (mission: MissionRow, row: Pick<TriggerRow, 'id' | 'name' | 'source' | 'enabled'>, scripts: readonly ScriptPin[]) => void;
  /** What the agent reads after a trigger saved without a card: true to the switch it was saved with. */
  unattendedMessage: (enabled: boolean, scripts: boolean) => string;
}
