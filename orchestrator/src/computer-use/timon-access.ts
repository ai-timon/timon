/**
 * What an agent that drives this computer's screen may do in Timon itself:
 *
 * - `off` (the default, and what an update leaves): it neither sees nor touches Timon's windows;
 * - `protected`: it sees and acts in Timon, except where rights are granted or secrets shown;
 * - `full`: every protection of Timon's windows is lifted, so the agent can approve its own requests.
 *
 * The key stays out of the settings registry on purpose: the generic `PUT /api/settings/:key` and the
 * CLI take a `settings:write` permission, which a token may hold. Only `PUT /api/computer/timon-access`
 * writes it, for a signed-in superadmin. Read at each command (`native-computer-provider.ts`) and
 * enforced by the desktop app, which draws the windows in question.
 */
import { z } from 'zod';
import { dbApi } from '../db.js';

export const TIMON_ACCESS_LEVELS = ['off', 'protected', 'full'] as const;
export type TimonAccess = (typeof TIMON_ACCESS_LEVELS)[number];

/** The body of the one route that writes it. */
export const timonAccessBody = z.object({ level: z.enum(TIMON_ACCESS_LEVELS) }).strict();

export const TIMON_ACCESS_KEY = 'computer_use.timon_access';

/** An absent or unreadable value is `off`: nothing but the person's choice opens Timon. */
export function timonAccess(): TimonAccess {
  const stored = dbApi.getAllSettings()[TIMON_ACCESS_KEY];
  return TIMON_ACCESS_LEVELS.find((level) => level === stored) ?? 'off';
}

export function setTimonAccess(level: TimonAccess): void {
  if (level === 'off') dbApi.deleteSetting(TIMON_ACCESS_KEY);
  else dbApi.setSetting(TIMON_ACCESS_KEY, level);
}
