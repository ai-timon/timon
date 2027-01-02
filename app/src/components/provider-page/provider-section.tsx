'use client';

import type { ReactElement, ReactNode } from 'react';
import { Info, MoreHorizontal } from 'lucide-react';
import { IconButton } from '@/components/kit/actions/icon-button';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { t } from '@/lib/i18n';
import { cn } from '@/components/kit/cn';

/**
 * The frame of one section of a provider page: a short label, then a card of
 * rows (`ProviderSettingRow`). The common sections and a plugin's own use it,
 * so the page reads as one, whoever wrote each part. It is the kit's
 * `SettingsSection` under the props plugins already pass.
 *
 * No paragraph under the label: what a section is for shows in its rows. A
 * `description` is kept for the plugins that pass one, folded behind an
 * information mark at the end of the label's line.
 */
export function ProviderSection({ title, description, actions, children, className }: {
  title: string;
  description?: ReactNode;
  /** Small controls at the right of the label (a discreet link). */
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}): ReactElement {
  const head = description || actions ? <>{description ? <SectionHelp description={description} /> : null}{actions}</> : undefined;
  return (
    <SettingsSection title={title} aria-label={title} actions={head} className={className}>
      {children}
    </SettingsSection>
  );
}

/** The section's help, out of the way: a hover title, and the words for a screen reader. */
function SectionHelp({ description }: { description: ReactNode }): ReactElement {
  return (
    <span className="inline-flex shrink-0 items-center" title={typeof description === 'string' ? description : undefined}>
      <Info aria-hidden strokeWidth={1.75} className="size-kit-icon-size-sm text-kit-muted-foreground" />
      <span className="sr-only">{description}</span>
    </span>
  );
}

/**
 * One row of a provider section's card: at the left a title and one line of
 * status or value, at the right ONE main action, the others in a "…" menu
 * before it, so that every action ends on the same edge.
 * What a row unfolds after a gesture (sign-in steps, a form) goes in
 * `children`, under it, never in permanence.
 *
 * It wears the clothes of the kit's `SettingsRow` without being one: its title
 * and its status are nodes, which the plugins' contract promises.
 */
export function ProviderSettingRow({ title, status, leading, action, menu, menuLabel, children, className, ...data }: {
  title: ReactNode;
  /** One line under the title, muted: a state, a value. */
  status?: ReactNode;
  /** Before the title: a logo, an icon. */
  leading?: ReactNode;
  /** The row's main action: one button, a switch. */
  action?: ReactNode;
  /** The secondary actions, as `DropdownMenuItem`s: painted in the "…" menu. */
  menu?: ReactNode;
  /** The "…" button's accessible name; "More actions" by default. */
  menuLabel?: string;
  /** Unfolded under the row. */
  children?: ReactNode;
  className?: string;
  [data: `data-${string}`]: string | undefined;
}): ReactElement {
  return (
    <div className={cn('rounded-kit-item px-4 py-2.5', className)} {...data}>
      <div className={cn('flex min-w-0 items-center gap-x-4 gap-y-2', status ? 'min-h-9' : 'min-h-7')}>
        {leading ? <span className="flex shrink-0 items-center">{leading}</span> : null}
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-kit-ui font-semibold text-kit-foreground">{title}</div>
          {status ? <div className="min-w-0 text-kit-small text-kit-muted-foreground">{status}</div> : null}
        </div>
        {action || menu ? (
          <div className="flex shrink-0 items-center gap-1 kit-coarse:min-h-kit-touch-target">
            {menu ? <ProviderSettingMenu label={menuLabel}>{menu}</ProviderSettingMenu> : null}
            {action}
          </div>
        ) : null}
      </div>
      {children ? <div className="mt-3 space-y-3 empty:hidden">{children}</div> : null}
    </div>
  );
}

/**
 * The "…" of a row. Non-modal: an item that opens a dialog would otherwise
 * leave the page unclickable while the menu closes (`menu-opens-dialog.test.ts`).
 */
export function ProviderSettingMenu({ label, children }: { label?: string; children: ReactNode }): ReactElement {
  const name = label ?? t('providerPage.more');
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <IconButton size="sm" icon={<MoreHorizontal />} className="text-kit-muted-foreground" aria-label={name} data-row-menu />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
