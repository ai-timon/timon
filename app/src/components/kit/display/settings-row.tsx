'use client';

import { useId, type ComponentProps, type ReactElement } from 'react';
import { cn } from '../cn';
import { KIT_DISABLED } from '../states';

interface ControlProps {
  'aria-labelledby': string;
  'aria-describedby': string;
  disabled: boolean;
}

export interface SettingsRowProps extends Omit<ComponentProps<'div'>, 'children' | 'title'> {
  title: string;
  /** When disabled, explain why here. */
  description: string;
  variant: 'switch' | 'select' | 'segmented' | 'stacked';
  disabled?: boolean;
  control: (props: ControlProps) => ReactElement;
}

export function SettingsRow({ title, description, variant, disabled = false, control, className, ...props }: SettingsRowProps): ReactElement {
  const titleId = useId();
  const descriptionId = useId();
  const toggle = variant === 'switch';
  const Row = toggle ? 'label' : 'div';
  return (
    <div {...props} className={cn('[container-type:inline-size]', className)}>
      <Row aria-disabled={disabled || undefined} className={cn(
        'flex min-h-kit-settings-row-height items-center justify-between gap-4 rounded-kit-item px-4 py-3',
        // A switch is narrow enough to stay beside its text on any phone.
        variant === 'stacked' ? 'flex-col items-start' : !toggle && '[@container(max-width:359px)]:flex-col [@container(max-width:359px)]:items-start',
        toggle && 'cursor-pointer kit-hover:bg-[color:color-mix(in_srgb,var(--kit-foreground)_var(--kit-state-hover),transparent)] motion-safe:transition-colors motion-safe:duration-kit-fast',
        KIT_DISABLED,
      )}>
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span id={titleId} className="block text-kit-ui font-semibold text-kit-foreground">{title}</span>
          <span id={descriptionId} className="mt-0.5 block text-kit-small text-kit-muted-foreground">{description}</span>
        </span>
        <span className="flex max-w-full shrink-0 items-center kit-coarse:min-h-kit-touch-target">
          {control({ 'aria-labelledby': titleId, 'aria-describedby': descriptionId, disabled })}
        </span>
      </Row>
    </div>
  );
}
