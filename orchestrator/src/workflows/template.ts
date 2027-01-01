/**
 * One step of a path. Only own keys are data: `toString` or `constructor` read
 * through the prototype would print "undefined" and make `exists` true. An
 * array answers to its indexes alone, so `length` is not a field either.
 */
function step(value: unknown, key: string): unknown {
  if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
  if (Array.isArray(value) && !(/^(0|[1-9]\d*)$/.test(key) && Number(key) < value.length)) return undefined;
  return (value as Record<string, unknown>)[key];
}
// `-` is admitted in path segments: the builder names nodes `agent-1`, `script-1`.
function get(ctx: unknown, path: string): unknown { return path.split('.').reduce<unknown>(step, ctx); }
export function interpolateTemplate(template: string, context: unknown): string { return template.replace(/{{\s*([a-zA-Z][\w.-]*)\s*}}/g, (_m,path) => { const v=get(context,path); return v === undefined ? '' : typeof v==='string' ? v : JSON.stringify(v); }); }
export { get as contextValue };
