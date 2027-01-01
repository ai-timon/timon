import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS } from '../states';

export interface SwitchProps extends Omit<ComponentProps<'button'>, 'children' | 'type'> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Beside the switch. Omit when a SettingsRow labels the button by id. */
  label?: ReactNode;
}

export function Switch({ checked, onCheckedChange, onClick, label, className, ...props }: SwitchProps): ReactElement {
  const button = (
    <button {...props} type="button" role="switch" aria-checked={checked}
      onClick={(event) => {
        if (props['aria-disabled'] === true || props['aria-disabled'] === 'true') return;
        onClick?.(event);
        if (!event.defaultPrevented) onCheckedChange(!checked);
      }}
      className={cn(
        'relative inline-flex h-kit-switch-height w-kit-switch-width shrink-0 items-center rounded-kit-control',
        "before:absolute before:-inset-x-1 before:-inset-y-0.5 before:content-[''] kit-coarse:before:-inset-y-3",
        checked ? '[--kit-fill:var(--kit-primary)]' : '[--kit-fill:var(--kit-control-off)]',
        KIT_FILL, KIT_FOCUS, KIT_DISABLED, className,
      )}>
      <span aria-hidden="true" className={cn(
        'absolute start-[calc((var(--kit-switch-height)-var(--kit-switch-thumb))/2)] size-kit-switch-thumb rounded-full',
        'motion-safe:transition-transform motion-safe:duration-kit-base motion-safe:ease-kit-out',
        checked ? 'translate-x-[calc(var(--kit-switch-width)-var(--kit-switch-height))] rtl:-translate-x-[calc(var(--kit-switch-width)-var(--kit-switch-height))] bg-kit-primary-foreground' :
          'bg-kit-foreground',
      )} />
    </button>
  );
  return label == null ? button : (
    <label className="inline-flex min-h-6 items-center gap-3 text-kit-ui text-kit-foreground kit-coarse:min-h-kit-touch-target has-[:disabled]:cursor-not-allowed">
      {button}<span className={cn(props.disabled && 'opacity-kit-disabled')}>{label}</span>
    </label>
  );
}
