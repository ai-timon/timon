'use client';

import { createContext, useContext } from 'react';

/** The attribute the styles of a package are written for (`scripts/build-package.mjs`). */
export const PACKAGE_SCOPE = 'data-timon-plugin';

/** The package whose surface is being painted: set by `scopedToPackage`. */
export const PackageScopeContext = createContext<string | null>(null);

/**
 * For what a component of `@timon/ui` paints in the body: a dialog, a menu, a
 * popover. It leaves the package's own node in the page, not in React: spread
 * on the panel, this keeps the package's styles on it.
 */
export function usePackageScope(): { [PACKAGE_SCOPE]?: string } {
  const id = useContext(PackageScopeContext);
  return id ? { [PACKAGE_SCOPE]: id } : {};
}
