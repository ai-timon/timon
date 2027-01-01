'use client';

/**
 * The chat page as host of the island workspace (`docs/ISLAND-WORKSPACE.md`
 * §1, step 7). The conversation fills the route island. Columns are sibling
 * widget islands in the workspace.
 */

import type { ReactElement, ReactNode } from 'react';
import { IslandUnderlay } from '@/components/island-underlay';
import { IslandWorkspace, useIslandWorkspacePainted } from '@/components/islands/island-workspace';

/**
 * The conversation on the route and conversation islands share the chat
 * group so the workspace can choose its primary conversation.
 */
export const CHAT_COLUMNS_EXCLUSIVE = 'chat.columns';

/**
 * A compact chat (a multichat cell) or one already in an island never hosts a
 * workspace: no recursion (§1).
 */
export function ChatIslandHost({ embedded, children, sideColumnsWidth, sideColumnsGap, focusChat }: {
  embedded: boolean; children: ReactNode; sideColumnsWidth?: number; sideColumnsGap?: number; focusChat?: boolean;
}): ReactElement {
  if (embedded) return <>{children}</>;
  return (
    <IslandWorkspace
      routeExclusive={CHAT_COLUMNS_EXCLUSIVE}
      sideColumnsWidth={sideColumnsWidth}
      sideColumnsGap={sideColumnsGap}
      swipeTabs={sideColumnsWidth !== undefined}
      focusChat={focusChat}
      className="contents"
      // The chat paints edge to edge: the workspace keeps its islands off the
      // nav rail and the chrome's edges, as `IslandUnderlay` did. A phone has
      // no rail on the left, so no gutter on the right either: the composer
      // would stand off centre.
      splitClassName="relative min-h-0 flex-1 pb-[var(--timon-island-gap)] pl-[var(--timon-nav-w)] md:pr-[var(--timon-island-gap)]"
      route={children}
    />
  );
}


/** The underlay stands in for an island while the chat is alone; islands paint their own. */
export function ChatIslandUnderlay(): ReactElement | null {
  return useIslandWorkspacePainted() ? null : <IslandUnderlay />;
}
