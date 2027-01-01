/**
 * The Marketplace was at `/plugins`. The old addresses are redirected
 * (`next.config.mjs`), and what a person stored under them is still found.
 * Mirrored in `orchestrator/src/moved-pages.ts` (the two packages share no
 * import).
 */
export const MARKETPLACE_PATH = '/marketplace';
export const FORMER_MARKETPLACE_PATH = '/plugins';

/** `from` or anything under it, rewritten to `to`; any other path as it is. */
function moved(path: string, from: string, to: string): string {
  if (!path.startsWith(from)) return path;
  const rest = path.slice(from.length);
  return rest === '' || /^[/?#]/.test(rest) ? `${to}${rest}` : path;
}

/** An address as it reads today. */
export function currentPath(path: string): string {
  return moved(path, FORMER_MARKETPLACE_PATH, MARKETPLACE_PATH);
}

/**
 * The pathname a view's rows are hashed with: the one they were first written
 * under. A hashed key cannot be renamed, so the key keeps the old name and
 * every saved layout stays where it is.
 */
export function storageView(view: string): string {
  return moved(view, MARKETPLACE_PATH, FORMER_MARKETPLACE_PATH);
}
