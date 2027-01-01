import type { ComponentProps, ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';
import { Logo } from './logo';

export interface TopBarProps extends ComponentProps<'header'> {
  homeHref: string;
  contentId: string;
  expert?: boolean;
  tabs?: ReactNode;
  heads?: ReactNode;
  search?: ReactNode;
  compactSearch?: ReactNode;
  quotas?: ReactNode;
  mode?: ReactNode;
  notifications: ReactNode;
  newTask?: ReactNode;
  account?: ReactNode;
  menu: ReactNode;
}

export function TopBar({ homeHref, contentId, expert, tabs, heads, search, compactSearch, quotas, mode, notifications, newTask, account, menu, className, ...props }: TopBarProps) {
  return (
    <header {...props} className={cn('flex h-kit-phone-header-height items-center bg-kit-chrome pr-1 text-kit-muted-foreground sm:h-kit-topbar-height sm:gap-1 sm:pl-1 sm:pr-3', className)}>
      <a href={'#' + contentId} className={cn('sr-only focus:not-sr-only focus:absolute focus:left-3 focus:z-50 focus:rounded-kit-control focus:bg-kit-surface-3 focus:px-4 focus:py-3 focus:text-kit-foreground', KIT_FOCUS)}>
        {t('kitOverlays.skip')}
      </a>
      <Logo href={homeHref} expert={expert} className="peer" />
      {/* The unveiled word lies over the first tab, which steps aside under it: nothing moves. */}
      {expert && <div className="hidden min-w-0 overflow-x-auto [scrollbar-width:none] peer-hover:[mask-image:linear-gradient(to_right,transparent_84px,currentColor_112px)] peer-focus-visible:[mask-image:linear-gradient(to_right,transparent_84px,currentColor_112px)] sm:block">
        <div className="lg:hidden">{heads}</div>
        <div className="hidden lg:block">{tabs}</div>
      </div>}
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <div className="hidden lg:contents">{search}</div>
        <div className="hidden sm:contents lg:hidden">{compactSearch}</div>
        <div className="hidden sm:contents">{quotas}{mode}</div>
        {notifications}
        <div className="hidden sm:contents">{newTask}{account}</div>
        <div className="contents sm:hidden">{menu}</div>
      </div>
    </header>
  );
}
