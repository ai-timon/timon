import type { ReactElement, ReactNode } from 'react';
import { cn } from '../cn';
import { Button, type ButtonProps } from './button';

export interface IconButtonProps extends Omit<ButtonProps, 'children' | 'variant' | 'icon'> {
  'aria-label': string;
  icon: ReactNode;
  variant?: 'ghost' | 'secondary' | 'primary';
  /** Wrap the trigger in the overlay family's Tooltip when available. */
  tooltip?: (trigger: ReactElement, name: string) => ReactElement;
}

export function IconButton({ icon, variant = 'ghost', size = 'md', tooltip, className, ...props }: IconButtonProps): ReactElement {
  const name = props['aria-label'];
  const trigger = (
    <Button title={tooltip ? undefined : name} {...props} variant={variant} size={size}
      className={cn(
        'p-0 kit-coarse:min-w-kit-touch-target kit-coarse:min-h-kit-touch-target',
        size === 'sm' ? 'w-kit-button-height-sm kit-coarse:before:content-none' :
          size === 'lg' ? 'w-kit-button-height-lg' : 'w-kit-control-height',
        className,
      )}>
      <span aria-hidden="true" className={cn('flex [&_svg]:stroke-[1.75]', size === 'sm' ? '[&_svg]:size-kit-icon-size-sm' : '[&_svg]:size-kit-icon-size')}>
        {icon}
      </span>
    </Button>
  );
  return tooltip ? tooltip(trigger, name) : trigger;
}
