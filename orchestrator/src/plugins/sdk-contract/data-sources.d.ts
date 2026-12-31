// Generated from packages/sdk/src/contract/data-sources.ts by packages/sdk/scripts/gen-daemon-contract.mjs: do not edit.
/** `ctx.dataSources` (API 44): live figures a plugin offers to the blank widgets of the cockpit. */
import type { PluginIntegrationSchema, PluginJsonValue } from './integration.js';
export type PluginDataSourceRequest = {
    /** The account whose widget shows the figure: read what this person may see, and nothing else. */
    readonly ownerUserId: string;
    /** Aborted after 15 seconds, and when the plugin unloads. */
    readonly signal: AbortSignal;
};
export type PluginDataSourceDefinition = {
    /**
     * Lowercase letters, digits and `-`, 1 to 40, starting with a letter. The
     * catalogue shows it as `<plugin id>/<id>`, which is what a widget names.
     */
    id: string;
    /** One line, up to 80 characters. A person reads it when the source stops answering. */
    title: string;
    /** For the agent that writes the page: what each field holds, its unit. Up to 1000 characters. */
    description: string;
    /**
     * A made-up value of the shape `read` returns. Agents see it before any
     * person's figures; it must pass `schema`.
     */
    sample: PluginJsonValue;
    /** Checks every value (a Zod schema fits). A value it refuses is not shown. */
    schema: PluginIntegrationSchema;
    /** Seconds before a value on screen is read again: 10 to 3600, 60 by default. */
    refreshSeconds?: number;
    /**
     * The current value, JSON of at most 64 KiB. Called only while a widget that
     * uses it is on screen, one call at a time per account, outside any request
     * (`ctx.user()` is undefined). A throw keeps the last value on screen, with its
     * age; its message goes to the daemon's log and to nobody else.
     */
    read(request: PluginDataSourceRequest): PluginJsonValue | Promise<PluginJsonValue>;
};
export type PluginDataSourceHandle = {
    /**
     * The value moved: read it again now rather than at the next interval, for one
     * account or for all. Calls are grouped, at most one read every 2 seconds.
     */
    changed(ownerUserId?: string): void;
    /** Withdraws the source. Done by itself when the plugin unloads. */
    dispose(): void;
};
export type PluginDataSources = {
    /** At most 16 per plugin. Throws on an invalid definition or an id already taken. */
    register(definition: PluginDataSourceDefinition): PluginDataSourceHandle;
};
