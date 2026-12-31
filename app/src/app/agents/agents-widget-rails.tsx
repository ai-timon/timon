'use client';

export const AGENTS_LEFT_ZONE = 'agents.left.widget';

/**
 * The Projects view uses the same content inset inside the route island.
 * Keep the SDK hook so installed views pick it up without a rebuild.
 */
export function useAgentsContentClass(): string {
  return 'px-3 pl-[calc(var(--timon-nav-w)+12px)] pt-[calc(var(--timon-topbar-h)+16px+var(--timon-agents-switch-h,0px))]';
}
