/**
 * The Marketplace was at `/plugins`: what names a page by its old address still
 * reaches it, and what was stored under it is still found. Mirror of
 * `app/src/lib/moved-pages.ts`.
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

/** The pathname a view's rows are hashed with: the one they were first written under. */
export function storageView(view: string): string {
  return moved(view, MARKETPLACE_PATH, FORMER_MARKETPLACE_PATH);
}

/**
 * A role written before the move names the page by its old address, or its menu
 * entry by its old slug. Read when a grant is matched: roles are never rewritten.
 */
export function currentPermission(permission: string): string {
  if (permission === 'nav:plugins') return 'nav:marketplace';
  return permission.startsWith('page:') ? `page:${currentPath(permission.slice('page:'.length))}` : permission;
}
