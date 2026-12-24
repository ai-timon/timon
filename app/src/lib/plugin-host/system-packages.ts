/**
 * The packages of Timon this page runs: a module the product used to bundle,
 * now installed and removed like any plugin. The daemon says which ones they
 * are, from who signed the files, and the loader records it for as long as
 * the package is mounted. Nothing here is read from what a plugin says.
 */
const mounted = new Map<string, symbol>();

export function markSystemPackage(pluginId: string): () => void {
  const mark = Symbol(pluginId);
  mounted.set(pluginId, mark);
  return () => { if (mounted.get(pluginId) === mark) mounted.delete(pluginId); };
}

/** Part of the product: one of its modules, or a package signed by Timon. */
export function isProductPlugin(pluginId: string): boolean {
  return pluginId.startsWith('@timon/') || mounted.has(pluginId);
}
