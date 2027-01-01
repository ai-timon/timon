'use client';

import { useContext, useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { cn } from '../cn';
import { GroupedRows } from '../display/settings-row-group';

export interface SettingsSectionProps extends Omit<ComponentProps<'section'>, 'title'> {
  title?: string;
  /** Who these settings apply to, when one page mixes scopes: "For you". */
  scope?: string;
  /** One small button at most, and a menu. */
  actions?: ReactNode;
}

/**
 * The one line the library draws, asked for by the maintainer (01/01/2027):
 * between two rows of a group, it leads the eye from a label to its control.
 * It starts at the text, after an avatar when both rows have one, and gives
 * way around a row lit by the pointer.
 */
const RULE = [
  '[&>*]:relative',
  "[&>*+*]:before:pointer-events-none [&>*+*]:before:absolute [&>*+*]:before:inset-x-4 [&>*+*]:before:top-0 [&>*+*]:before:z-[1] [&>*+*]:before:content-['']",
  '[&>*+*]:before:h-px',
  '[&>*+*]:before:bg-[color:color-mix(in_srgb,var(--kit-foreground)_var(--kit-row-rule),transparent)]',
  '[&>[data-row-head]+[data-row-head]]:before:start-16',
  '[@media(hover:hover)]:[&>[data-row-live]:hover]:before:opacity-0 [@media(hover:hover)]:[&>[data-row-live]:hover+*]:before:opacity-0',
].join(' ');

/**
 * A titled group of SettingsRow on one surface. Inside another section, such as
 * the rows a plugin adds to it, it draws the line between its rows and no
 * surface of its own.
 */
export function SettingsSection({ title, scope, actions, children, className, ...props }: SettingsSectionProps): ReactElement {
  const id = useId();
  const nested = useContext(GroupedRows);
  return (
    <section {...props} aria-labelledby={title ? id : props['aria-labelledby']} className={cn('flex min-w-0 flex-col gap-2', className)}>
      {(title || actions) && <div className="flex min-h-kit-button-height-sm flex-wrap items-center gap-x-2 gap-y-1">
        {title && <h3 id={id} className="text-kit-ui font-semibold text-kit-foreground-2">{title}</h3>}
        {scope && <span className="text-kit-small text-kit-muted-foreground">{scope}</span>}
        {actions && <div className="ms-auto flex shrink-0 items-center gap-1">{actions}</div>}
      </div>}
      <GroupedRows.Provider value>
        <div className={cn(!nested && 'rounded-kit-card bg-kit-surface-1 p-1', RULE)}>{children}</div>
      </GroupedRows.Provider>
    </section>
  );
}
