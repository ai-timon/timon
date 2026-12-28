import type { ComponentProps, MouseEvent, ReactElement, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../cn';
import { Spinner } from '../spinner';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';

/**
 * Triggers an action. The label is a verb that says what will happen, on one
 * line. One `primary` per screen or dialog; `danger` only for what cannot be
 * undone, always confirmed.
 */
const button = cva(
  [
    'relative inline-flex min-w-0 max-w-full shrink-0 select-none items-center justify-center rounded-kit-control',
    'whitespace-nowrap text-kit-ui font-semibold',
    // The forced colours of Windows drop every fill: there, and only there, an edge is what shows a button.
    'forced-colors:border',
    KIT_FOCUS,
    KIT_DISABLED,
  ],
  {
    variants: {
      variant: {
        primary: [KIT_FILL, KIT_PRESS, '[--kit-fill:var(--kit-primary)] text-kit-primary-foreground'],
        secondary: [KIT_FILL, KIT_PRESS, '[--kit-fill:var(--kit-control)] text-kit-foreground'],
        ghost: [KIT_FILL, KIT_PRESS, '[--kit-fill:transparent] text-kit-foreground-2 kit-hover:text-kit-foreground'],
        danger: [KIT_FILL, KIT_PRESS, '[--kit-fill:var(--kit-destructive)] text-kit-primary-foreground'],
        link: 'text-kit-primary-text underline-offset-[3px] kit-hover:underline kit-press:underline forced-colors:border-0',
      },
      size: {
        // The target of a small button grows around it, the button does not.
        sm: "h-kit-button-height-sm px-3 kit-coarse:before:absolute kit-coarse:before:-inset-2 kit-coarse:before:content-['']",
        md: 'h-kit-control-height px-4 kit-coarse:min-h-kit-touch-target',
        lg: 'h-kit-button-height-lg px-5',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto rounded-kit-inline px-0 kit-coarse:min-h-0' }],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

type Look = VariantProps<typeof button>;

/** The look of a button on something that is not one: a real link (`<Link className={buttonClass({ variant: 'link' })}>`). */
export function buttonClass({ variant, size, className }: Look & { className?: string } = {}): string {
  return cn(button({ variant, size }), className);
}

export interface ButtonProps extends ComponentProps<'button'>, Look {
  /** A Lucide icon before the label; the button sizes it. */
  icon?: ReactNode;
  /** Something is under way: a spinner over the faded label, same width, same name, clicks ignored. */
  loading?: boolean;
}

export function Button({ variant, size, icon, loading = false, className, children, onClick, type = 'button', ...props }: ButtonProps): ReactElement {
  const blocked = loading || props['aria-disabled'] === true || props['aria-disabled'] === 'true';
  // Not `disabled`: the button would lose the focus the person left on it. Prevented as
  // well as ignored, since Enter in a form's field submits through this same click.
  const click = (event: MouseEvent<HTMLButtonElement>): void => {
    if (blocked) event.preventDefault();
    else onClick?.(event);
  };
  return (
    <button {...props} type={type} aria-busy={loading || undefined} onClick={click} className={buttonClass({ variant, size, className: cn(loading && 'cursor-progress', className) })}>
      {/* Faded, not hidden: a hidden label would take the button's name with it. */}
      <span className={cn('inline-flex min-w-0 items-center gap-2', loading && 'opacity-0')}>
        {icon ? <span aria-hidden="true" className={cn('inline-flex shrink-0 [&_svg]:stroke-[1.75]', size === 'sm' ? '[&_svg]:size-kit-icon-size-sm' : '[&_svg]:size-kit-icon-size')}>{icon}</span> : null}
        <span className="truncate">{children}</span>
      </span>
      {loading ? <span className="absolute inset-0 flex items-center justify-center"><Spinner className="size-[18px]" /></span> : null}
    </button>
  );
}
