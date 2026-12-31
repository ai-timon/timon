/**
 * An account's own arrangement of the TIMs list (the `/bots` page and its
 * card): the order it gave its TIMs and the ones it took off the list, stored
 * as JSON in `user_prefs.tims_list`.
 *
 * Names only, and a matter of display: taking a TIM off the list touches
 * neither the agent, its memory, its missions nor its routines. Nothing here
 * checks a name against the agents that exist: a TIM of the list the account
 * cannot see for now keeps its place. A rename and a deletion are carried over
 * by the agent operations themselves (`renameInTimsList`, `dropFromTimsList`),
 * so a TIM created later under a freed name shows like any new one.
 */
import { z } from 'zod';

/** A ceiling, not a product limit. */
export const TIMS_LIST_MAX = 2000;

const AgentNameSchema = z.string().trim().min(1).max(255);

export const TimsListBodySchema = z.object({
  /** The order the account gave, all sections together; a TIM left out follows, by name. */
  order: z.array(AgentNameSchema).max(TIMS_LIST_MAX),
  /** The TIMs taken off the list. */
  hidden: z.array(AgentNameSchema).max(TIMS_LIST_MAX),
}).strict();

export type TimsList = z.infer<typeof TimsListBodySchema>;

/** Each name once, first occurrence kept. */
export function normalizeTimsList(list: TimsList): TimsList {
  return { order: [...new Set(list.order)], hidden: [...new Set(list.hidden)] };
}

/** The stored column, read defensively: a malformed value is the untouched list, never a throw. */
export function parseStoredTimsList(raw: string | null | undefined): TimsList {
  if (!raw) return { order: [], hidden: [] };
  try {
    const parsed = TimsListBodySchema.safeParse(JSON.parse(raw));
    if (parsed.success) return normalizeTimsList(parsed.data);
  } catch {
    /* not JSON: the untouched list */
  }
  return { order: [], hidden: [] };
}

/** The list once `oldName` is called `newName`; null when it does not name it. */
export function renameInTimsList(list: TimsList, oldName: string, newName: string): TimsList | null {
  if (!list.order.includes(oldName) && !list.hidden.includes(oldName)) return null;
  const swap = (names: string[]): string[] => names.map((name) => (name === oldName ? newName : name));
  return normalizeTimsList({ order: swap(list.order), hidden: swap(list.hidden) });
}

/** The list without `name`; null when it does not name it. */
export function dropFromTimsList(list: TimsList, name: string): TimsList | null {
  if (!list.order.includes(name) && !list.hidden.includes(name)) return null;
  const without = (names: string[]): string[] => names.filter((other) => other !== name);
  return { order: without(list.order), hidden: without(list.hidden) };
}
