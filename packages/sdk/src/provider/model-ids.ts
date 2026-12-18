// Provider contract of `@timon-ai/sdk/provider` (MIT): the daemon's module of the same path, as
// types and the contract's constants. Functions and classes are declared, not implemented: their
// behaviour reaches a plugin through `ctx.provider.runtime`. A daemon test holds this copy equal to
// its original (`sdk-provider-mirror.test.ts`): change both together.
/**
 * Reading a model list out of what a CLI or an endpoint answers.
 */
/**
 * Model ids from a `session/new` result. Two shapes, read in turn: the ACP
 * `models.availableModels[].modelId` of the session-model extension, and the
 * newer `configOptions` whose `model` category lists its `options[].value`.
 */
export declare function modelIdsFromSessionNew(result: unknown): string[];
/**
 * The name the agent shows for each model of a `session/new` result
 * (`availableModels[].name`, or the `name` of a `model` option's choice), by id.
 * Raw text: the caller decides what is fit to show. An id listed twice keeps
 * its first name.
 */
export declare function modelNamesFromSessionNew(result: unknown): Map<string, string>;
/**
 * `Dialect.discoverModels` may answer plain ids or `{ slug, … }` objects; this
 * is the one reading of both, dropping what has no usable slug. (The catalogue
 * treats an empty answer as a failure, so a provider whose probe finds nothing
 * should reject rather than resolve `[]`.)
 */
export declare function normalizeDiscoveredModels(found: ReadonlyArray<string | {
    slug: string;
    label?: string;
    supportedReasoningLevels?: string[];
    contextWindow?: number;
}>): Array<{
    slug: string;
    label?: string;
    supportedReasoningLevels?: string[];
    contextWindow?: number;
}>;
/** The ids of an OpenAI-style `GET /models` body (`{ data: [{ id }] }`). Rejects
 *  a body of another shape or an empty list, as the catalogue's own fetch does. */
export declare function modelIdsFromList(body: unknown): string[];
