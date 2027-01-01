/**
 * What missions are for, as plugins keep it (`ctx.missionGroups`, API 45): a
 * goal, a client, a milestone. Timon has no such notion of its own; it asks the
 * plugins and finds the missions behind the work they name (`resolve.ts`).
 *
 * Nothing is kept between two reads: the plugin holds the truth, and answers
 * from what it has. What a read may cost is bounded here, not trusted to its
 * author, and a source that fails takes nothing but its own groups with it.
 */
import { z } from 'zod';
import { bus } from '../bus.js';
import { outsidePluginRequest } from '../plugins/als.js';
import { callIntegration } from '../plugins/integration-primitives.js';
import type { PluginMissionGroupHandle, PluginMissionGroupSource } from '../plugins/sdk-contract/mission-groups.js';
import { redactDeep } from '../secrets/redact.js';
import type { DbViewer } from '../users/owned.js';
import { thirdPartyPluginVisible } from '../users/surfaces.js';

/** A group as Timon names it: `<plugin id>:<id in the plugin>`. */
export const MISSION_GROUP_ID = /^[a-z0-9-]{1,64}:[A-Za-z0-9._:-]{1,100}$/;
export const MAX_GROUPS = 1_000;
export const MAX_GROUP_WORK = 10_000;
const READ_TIMEOUT_MS = 3_000;
/** Announced changes of one source are grouped over this long. */
const CHANGE_GAP_MS = 250;
/** Past that many accounts at once, everyone is told. */
const MAX_OWNERS = 100;

// eslint-disable-next-line no-control-regex
const line = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\u0000-\u001f\u007f-\u009f\u2028\u2029]*$/, 'expected one line');

/** A field Timon does not know yet is dropped: a plugin written for a later contract still shows its groups. */
const GroupSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9._:-]{1,100}$/),
  title: line(200),
  project: z.string().min(1).max(200).nullish().transform((v) => v ?? null),
  progress: z.object({
    done: z.number().int().min(0), total: z.number().int().min(0), percent: z.number().min(0).max(100).optional(),
  }).refine(({ done, total }) => done <= total, 'done exceeds total').nullish().transform((v) => v ?? null),
  note: line(500).nullish().transform((v) => v ?? null),
  rank: z.number().optional(),
  closedAt: z.number().int().min(0).nullish().transform((v) => v ?? null),
  work: z.array(z.object({ kind: z.enum(['mission', 'task', 'series', 'todo']), ref: z.string().min(1).max(255) })).max(MAX_GROUP_WORK),
});
const AnswerSchema = z.array(GroupSchema).max(MAX_GROUPS)
  .refine((groups) => new Set(groups.map((group) => group.id)).size === groups.length, 'two groups have the same id')
  .refine((groups) => groups.reduce((sum, group) => sum + group.work.length, 0) <= MAX_GROUP_WORK, `more than ${MAX_GROUP_WORK} pieces of work`);

export type MissionGroup = Omit<z.infer<typeof GroupSchema>, 'rank'> & {
  plugin: string;
  /** A person may put a mission in it from the list. */
  assignable: boolean;
};
type Assignment = { ownerUserId: string; groupId: string; missionId: string; remove: boolean };
type Source = {
  read(ownerUserId: string): Promise<z.infer<typeof AnswerSchema>>;
  /** Absent: the plugin lets nobody place a mission from the list. */
  assign?(assignment: Assignment): Promise<void>;
};

const sources = new Map<string, Source>();

/** `null`: for every account. */
const announce = (ownerUserId: string | null): void => bus.publish({ kind: 'mission_groups_changed', ownerUserId });

/** What `ctx.missionGroups.register` does. */
export function registerMissionGroupSource(pluginId: string, source: PluginMissionGroupSource): PluginMissionGroupHandle {
  const read = source?.read;
  if (typeof read !== 'function') throw new Error('mission groups: `read` must be a function');
  if (sources.has(pluginId)) throw new Error('mission groups: this plugin already has a source');
  const assign = source.assign;
  if (assign !== undefined && typeof assign !== 'function') throw new Error('mission groups: `assign` must be a function');
  const life = new AbortController();
  const entry: Source = {
    ...(assign ? {
      async assign(assignment) {
        await outsidePluginRequest(() => callIntegration(
          async (signal) => { await assign.call(source, Object.freeze({ ...assignment, signal })); }, { timeoutMs: READ_TIMEOUT_MS, signals: [life.signal] },
        ));
      },
    } : {}),
    async read(ownerUserId) {
      const answer = await outsidePluginRequest(() => callIntegration(
        async (signal) => read.call(source, Object.freeze({ ownerUserId, signal })), { timeoutMs: READ_TIMEOUT_MS, signals: [life.signal] },
      ));
      const groups = AnswerSchema.safeParse(answer);
      // The path says which field; zod's own message may quote the value.
      if (!groups.success) throw new Error(`invalid answer at \`${groups.error.issues[0]?.path.join('.') || '(root)'}\``);
      return groups.data;
    },
  };
  sources.set(pluginId, entry);
  announce(null);

  const owners = new Set<string | null>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  return Object.freeze({
    changed(ownerUserId?: string): void {
      if (life.signal.aborted) return;
      owners.add(ownerUserId ?? null);
      timer ??= setTimeout(() => {
        timer = null;
        const told = owners.has(null) || owners.size > MAX_OWNERS ? [null] : [...owners];
        owners.clear();
        for (const owner of told) announce(owner);
      }, CHANGE_GAP_MS);
      timer.unref?.();
    },
    dispose(): void {
      if (life.signal.aborted) return;
      life.abort(new Error('the source was withdrawn'));
      if (timer) clearTimeout(timer);
      if (sources.get(pluginId) === entry) sources.delete(pluginId);
      announce(null);
    },
  });
}

/**
 * The groups of `ownerUserId` the caller may see, open ones first, each plugin's
 * in its own order. `failing` names the plugins that did not answer.
 */
export async function readMissionGroups(
  viewer: DbViewer | null, ownerUserId: string | null,
): Promise<{ groups: MissionGroup[]; failing: string[] }> {
  if (ownerUserId === null) return { groups: [], failing: [] };
  const failing: string[] = [];
  const asked = [...sources].filter(([plugin]) => thirdPartyPluginVisible(viewer, plugin)).sort(([a], [b]) => a.localeCompare(b));
  const answers = await Promise.all(asked.map(async ([plugin, source]) => {
    try {
      const groups = await source.read(ownerUserId);
      return groups
        .map((group, at) => ({ group, rank: group.rank ?? at }))
        .sort((a, b) => a.rank - b.rank)
        .map(({ group: { rank: _, ...group } }): MissionGroup => ({
          ...group, id: `${plugin}:${group.id}`, plugin, assignable: source.assign !== undefined, title: redactDeep(group.title), note: group.note && redactDeep(group.note),
        }));
    } catch (error) {
      // Withdrawn meanwhile: it has no groups, rather than groups out of reach.
      if (sources.get(plugin) !== source) return [];
      failing.push(plugin);
      console.warn(`[mission-groups] ${plugin}: ${redactDeep(error instanceof Error ? error.message : 'read failed').slice(0, 300)}`);
      return [];
    }
  }));
  const groups = answers.flat();
  return { groups: [...groups.filter((group) => group.closedAt === null), ...groups.filter((group) => group.closedAt !== null)], failing };
}

/**
 * Puts a mission in a group of `ownerUserId`, or takes it out. The caller has
 * checked the mission; the group is looked up here, among those this person sees.
 */
export async function assignMissionToGroup(
  viewer: DbViewer | null, ownerUserId: string, { group: id, missionId, remove }: { group: string; missionId: string; remove: boolean },
): Promise<'done' | 'not_found' | 'read_only' | 'failed'> {
  const { groups } = await readMissionGroups(viewer, ownerUserId);
  const group = groups.find((each) => each.id === id);
  const source = group && sources.get(group.plugin);
  if (!source) return 'not_found';
  if (!source.assign) return 'read_only';
  try {
    await source.assign({ ownerUserId, groupId: id.slice(group.plugin.length + 1), missionId, remove });
    return 'done';
  } catch (error) {
    console.warn(`[mission-groups] ${group.plugin}: ${redactDeep(error instanceof Error ? error.message : 'assign failed').slice(0, 300)}`);
    return 'failed';
  }
}
