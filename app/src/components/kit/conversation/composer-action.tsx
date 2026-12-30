import type { ComponentProps } from 'react';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';

/** The faces of the round button: one place and size, another gesture. */
const TONE = {
  send: '[--kit-fill:var(--kit-primary)] text-kit-primary-foreground disabled:[--kit-fill:color-mix(in_srgb,var(--kit-foreground)_12%,transparent)] disabled:text-kit-muted-foreground',
  stop: '[--kit-fill:var(--kit-foreground)] text-kit-surface-0 kit-hover:opacity-90',
  recording: '[--kit-fill:color-mix(in_srgb,var(--kit-destructive)_15%,transparent)] text-kit-destructive',
  idle: '[--kit-fill:color-mix(in_srgb,var(--kit-foreground)_7%,transparent)] text-kit-foreground',
} as const;

export function ComposerAction({ tone, className, ...props }: ComponentProps<'button'> & {
  tone: keyof typeof TONE;
  'aria-label': string;
}) {
  return (
    <button type="button" title={props['aria-label']} {...props} className={cn(
      "relative grid size-8 shrink-0 place-items-center rounded-full kit-coarse:before:absolute kit-coarse:before:-inset-1.5 kit-coarse:before:content-['']",
      '[&_svg]:size-kit-icon-size disabled:cursor-not-allowed', KIT_FILL, KIT_PRESS, KIT_FOCUS, TONE[tone], className,
    )} />
  );
}
