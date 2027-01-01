// Generated from packages/sdk/src/contract/models.ts by packages/sdk/scripts/gen-daemon-contract.mjs: do not edit.
/** `ctx.models` (API 45): one question to a model, with no tool and no conversation. */
/** Structural: a Zod schema fits, and so does a small handwritten parser. */
export type PluginModelSchema<T> = {
    parse(value: unknown): T;
};
export type PluginModelQuestion<T = undefined> = {
    /**
     * The mission the question is about, one the caller can see. The question then
     * runs on that mission's backend, for its owner, and follows its fallbacks.
     * Without it: the default backend, for the caller.
     */
    missionId?: string;
    /** A backend of the catalogue (`ctx.backends`), in place of the mission's. */
    backend?: string;
    /** A model of that backend. By default its lightest one. */
    model?: string;
    /** What the model is asked to do, up to 20000 characters. */
    system: string;
    /**
     * What it is asked about, up to 200000 characters. Text an agent or a web page
     * wrote may try to steer the answer: say in `system` that it is data.
     */
    prompt: string;
    /**
     * Checks the answer, which must then be JSON: Timon asks the model for JSON
     * only, reads it and hands it to `parse`. Describe the shape in `system`.
     */
    schema?: PluginModelSchema<T>;
    /** For the whole call, every backend it tries included: 1000 to 300000 ms, 60000 by default. */
    timeoutMs?: number;
    /**
     * `auto`, the default: a backend out of quota or unavailable is passed over
     * for the next one of the fallback chain. `none`: it ends the call.
     */
    fallback?: 'auto' | 'none';
};
/** A backend a question or a message could not use. */
export type PluginSkippedBackend = {
    backend: string;
    model: string | null;
    /** `unavailable`: signed out, not usable by this account, or set aside after repeated failures. */
    reason: 'quota' | 'unavailable';
    /** When its quota reopens, epoch milliseconds, when the provider said so. */
    resetsAt: number | null;
};
export type PluginModelAnswer<T = undefined> = {
    text: string;
    /** What `schema` returned; `undefined` without a schema. */
    data: T;
    /** Where the answer came from. */
    backend: string;
    model: string | null;
    /** Backends passed over on the way, in order. Empty when the first one answered. */
    skipped: PluginSkippedBackend[];
};
/**
 * - `invalid`: the question breaks a bound of `PluginModelQuestion`;
 * - `not_found`: no such mission for the caller;
 * - `forbidden`: the caller's account may not start work (`missions:spawn`);
 * - `backend_exhausted`: no quota left, on the whole chain with `fallback: 'auto'`;
 * - `unavailable`: no backend can answer, for another reason than a quota;
 * - `timeout`: no answer in `timeoutMs`;
 * - `bad_answer`: the answer is not JSON, or `schema` refused it;
 * - `busy`: this plugin already has 4 questions running;
 * - `failed`: the backend failed.
 */
export type PluginModelErrorCode = 'invalid' | 'not_found' | 'forbidden' | 'backend_exhausted' | 'unavailable' | 'timeout' | 'bad_answer' | 'busy' | 'failed';
/** What `ask` throws, besides a permission or an operator's refusal. */
export type PluginModelFailure = Error & {
    readonly code: PluginModelErrorCode;
    /** With `backend_exhausted`: the first reopening a provider announced, epoch milliseconds. */
    readonly resetsAt: number | null;
    /** The backends passed over before the call ended. */
    readonly skipped: readonly PluginSkippedBackend[];
};
export type PluginModels = {
    /**
     * Asks once and answers once. The model gets no tool (the CLI's own are removed,
     * or refused where it cannot be started without them), no memory and nothing of
     * the conversation but what `prompt` holds; nothing is added to the mission.
     */
    ask<T = undefined>(question: PluginModelQuestion<T>): Promise<PluginModelAnswer<T>>;
};
