'use client';

/**
 * A page outside `AppFrame` as host of the island workspace
 * (`docs/ISLAND-WORKSPACE.md` §1, step 6): `/events`, `/agents`,
 * `/multichat`. These pages paint their own TopBar,
 * `fixed` over a full-height column, and offset their body by
 * `--timon-nav-w` and `--timon-topbar-h`. The TopBar stays outside; the body
 * is the route's island.
 *
 * Alone, the workspace is layout-neutral (`display: contents`): the body is
 * still a child of the page's column and paints exactly what it did. Split,
 * the container takes the column's room and keeps its islands under the top
 * bar and right of the nav rail, with the chrome's gutter around them — the
 * place `AppFrame` gives its own island.
 */

import type { ReactElement, ReactNode } from 'react';
import { IslandWorkspace } from './island-workspace';

/**
 * `flex-1` in a page column (`/events`), `h-full` in a plain block (`/agents`).
 * A phone has no rail on the left, so no gutter on the right either: a chat's
 * composer would stand off centre.
 */
export const PAGE_ISLAND_SPLIT_CLASS =
  'relative h-full min-h-0 min-w-0 flex-1 pb-[var(--timon-island-gap)] pl-[var(--timon-nav-w)] md:pr-[var(--timon-island-gap)] pt-[var(--timon-topbar-h)]';

export function PageIslandHost({ children, sideColumnsWidth, sideColumnsGap }: {
  children: ReactNode; sideColumnsWidth?: number; sideColumnsGap?: number;
}): ReactElement {
  return <IslandWorkspace className="contents" splitClassName={PAGE_ISLAND_SPLIT_CLASS} route={children}
    sideColumnsWidth={sideColumnsWidth} sideColumnsGap={sideColumnsGap} />;
}
