/**
 * The bounds of a goal, read once when it starts. Every value is brought back into
 * its range: whatever a setting holds, a goal has an end.
 */
import type { Context } from './timon.js';

const HOUR_MS = 3_600_000;
export const MAX_MS = 24 * HOUR_MS;
const MIN_MS = 60_000;
/** Turns in a row that a quota may end: past it, moving on leads nowhere. */
export const MAX_DRY = 10;

export type Limits = { maxMs: number; maxTurns: number; stallTurns: number; switchPercent: number };

const within = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

export function readLimits(settings: Context['settings']): Limits {
  const number = (key: string, fallback: number): number => {
    const value = Number(settings.get(key) ?? fallback);
    return Number.isFinite(value) ? value : fallback;
  };
  const hours = number('maxHours', 4);
  return {
    maxMs: Math.round(within((hours > 0 ? hours : 4) * HOUR_MS, MIN_MS, MAX_MS)),
    maxTurns: Math.floor(within(number('maxTurns', 0), 0, 10_000)),
    stallTurns: Math.floor(within(number('stallTurns', 3), 1, 5)),
    switchPercent: within(number('switchPercent', 90), 50, 95),
  };
}

/** The model that checks, when the operator chose one. */
export function readJudge(settings: Context['settings']): { backend?: string; model?: string } {
  const text = (key: string): string => String(settings.get(key) ?? '').trim();
  const backend = text('judgeBackend');
  const model = text('judgeModel');
  return { ...(backend ? { backend } : {}), ...(model ? { model } : {}) };
}
