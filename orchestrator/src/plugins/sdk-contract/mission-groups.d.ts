// Generated from packages/sdk/src/contract/mission-groups.ts by packages/sdk/scripts/gen-daemon-contract.mjs: do not edit.
/** `ctx.missionGroups` (API 45): what the missions of an account are for, as a plugin keeps it. */
/**
 * A piece of work a group names. Timon finds the missions behind it: a task
 * brings every task that followed it (review, merge…) and their missions, a
 * series all its tasks, a to-do idea the tasks that carry it out, a mission the
 * ones it started.
 */
export type PluginMissionGroupWork = {
    /** `series` is named by the id of the mission that opened it. */
    kind: 'mission' | 'task' | 'series' | 'todo';
    /** The id. Work that is gone, or that the account may not see, brings nothing. */
    ref: string;
};
export type PluginMissionGroup = {
    /** Stable, 1 to 100 letters, digits, `.`, `_`, `-` or `:`. Timon shows it as `<plugin id>:<id>`. */
    id: string;
    /** One line, up to 200 characters. */
    title: string;
    /** Slug of the project it belongs to, when it has one. */
    project?: string | null;
    /** Steps done over steps in all, and the share of the work they stand for when the steps do not weigh the same. */
    progress?: {
        done: number;
        total: number;
        percent?: number;
    } | null;
    /** One line under the title, up to 500 characters: the next step, what it waits for. */
    note?: string | null;
    /** Lowest first among the groups of the plugin; the order of the answer otherwise. */
    rank?: number;
    /** When it ended, in milliseconds. An ended group leaves the default list after a week. */
    closedAt?: number | null;
    work: readonly PluginMissionGroupWork[];
};
export type PluginMissionGroupRequest = {
    /** The account whose missions are shown: answer with this person's groups, and nothing else. */
    readonly ownerUserId: string;
    /** Aborted after 3 seconds, and when the plugin unloads. */
    readonly signal: AbortSignal;
};
export type PluginMissionGroupAssignment = {
    /** The account that asks, and whose group it is. */
    readonly ownerUserId: string;
    /** The id of the group, as `read` gave it. */
    readonly groupId: string;
    /** A mission this account may see: Timon checked it. */
    readonly missionId: string;
    /** Takes the mission out of the group, when the group names it itself. */
    readonly remove: boolean;
    readonly signal: AbortSignal;
};
export type PluginMissionGroupSource = {
    /**
     * Every group of the account, ended ones included: a mission keeps its group
     * once the work is over. At most 1000 groups and 10000 pieces of work.
     *
     * Called each time the groups are shown, outside any request (`ctx.user()` is
     * undefined): answer from what the plugin already holds. A throw, or an invalid
     * answer, leaves the missions without the plugin's groups, which Timon reports
     * as not answering; the message goes to the daemon's log only.
     */
    read(request: PluginMissionGroupRequest): readonly PluginMissionGroup[] | Promise<readonly PluginMissionGroup[]>;
    /**
     * A person puts a mission in one of the groups from the list of missions, or
     * takes it out. Without it, the list offers neither. Called outside any
     * request, like `read`; a throw tells the person it failed.
     */
    assign?(request: PluginMissionGroupAssignment): void | Promise<void>;
};
export type PluginMissionGroupHandle = {
    /** The groups of one account, or of all, moved: the screens that show them read them again. */
    changed(ownerUserId?: string): void;
    /** Withdraws the source. Done by itself when the plugin unloads. */
    dispose(): void;
};
export type PluginMissionGroups = {
    /** One source per plugin. Throws when it already has one. */
    register(source: PluginMissionGroupSource): PluginMissionGroupHandle;
};
