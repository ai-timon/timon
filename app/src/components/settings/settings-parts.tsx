'use client';

/** The small pieces several pages of Settings share, around the rows of the kit. */
import type { ReactElement, ReactNode } from 'react';
import { MoreHorizontal, RotateCcw } from 'lucide-react';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Slider, type SliderProps } from '@/components/kit/actions/slider';
import { Menu, type MenuGroup } from '@/components/kit/overlays/menu';
import { Tooltip } from '@/components/kit/overlays/tooltip';
import { t } from '@/lib/i18n';

export type SettingsScope = 'device' | 'you' | 'everyone';

/** Who a section applies to, said only where one page mixes several. */
export function scopeLabel(scope: SettingsScope): string {
  return t(`settingsPages.scope.${scope}`);
}

/** Back to what the product chose, before the control of a row. */
export function ResetButton({ label, onClick, disabled, ...data }: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  [data: `data-${string}`]: string | undefined;
}): ReactElement {
  return (
    <Tooltip label={label}>
      <IconButton {...data} size="sm" icon={<RotateCcw />} title="" aria-label={label} disabled={disabled} className="text-kit-muted-foreground" onClick={onClick} />
    </Tooltip>
  );
}

/** The quiet actions of a row, before its control. */
export function RowMenu({ label, groups, disabled }: { label: string; groups: MenuGroup[]; disabled?: boolean }): ReactElement {
  return <Menu title={label} groups={groups} trigger={<IconButton size="sm" icon={<MoreHorizontal />} aria-label={label} disabled={disabled} className="text-kit-muted-foreground" />} />;
}

/** A slider as a row of a section: it brings its own name and value. */
export function SliderRow({ children, ...props }: SliderProps & { children?: ReactNode }): ReactElement {
  return <div className="px-4 py-3"><Slider {...props} />{children}</div>;
}
