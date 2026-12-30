import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';

export type StatePanelProps = Omit<ComponentProps<'div'>, 'children' | 'title'> & (
  | { variant: 'loading'; label: string; children: ReactNode }
  | { variant: 'empty-compact'; title: string; action?: ReactNode }
  | { variant: 'empty'; title: string; description: string; head: ReactNode; flat?: boolean; actionLabel: string; actionIcon?: ReactNode; onAction: () => void }
  | { variant: 'error'; title: string; description: string; cause: string; userInitiated?: boolean; onRetry: () => void }
);

export function StatePanel({ className, ...props }: StatePanelProps): ReactElement {
  if (props.variant === 'loading') {
    const { variant, label, children, ...rest } = props;
    return (
      <div {...rest} className={className} aria-busy="true">
        <span className="sr-only">{label}</span>
        {children}
      </div>
    );
  }
  const fade = 'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast';
  if (props.variant === 'empty-compact') {
    const { variant, title, action, ...rest } = props;
    return (
      <div {...rest} className={cn(fade, 'flex flex-wrap items-baseline gap-2 text-kit-small text-kit-foreground-2', className)}>
        <h3>{title}</h3>{action}
      </div>
    );
  }
  const panel = cn(fade, 'flex flex-col items-center px-6 pb-6 pt-8 text-center text-kit-foreground', className);
  const titleClass = 'text-kit-title [overflow-wrap:anywhere]';
  // Narrow and balanced: two even lines under the title rather than one long one.
  const copy = 'mt-1 max-w-60 text-balance text-kit-small text-kit-foreground-2 [overflow-wrap:anywhere]';
  if (props.variant === 'error') {
    const { variant, title, description, cause, userInitiated, onRetry, ...rest } = props;
    return (
      <div {...rest} role={userInitiated ? 'alert' : undefined} className={panel}>
        <span aria-hidden="true" className="mb-3 mt-5 flex size-10 items-center justify-center rounded-kit-chip bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)] text-kit-destructive">
          <TriangleAlert strokeWidth={1.75} className="size-5" />
        </span>
        <h3 className={titleClass}>{title}</h3>
        <p className={copy}>{cause} {description}</p>
        <Button className="mt-4" icon={<RotateCw />} onClick={onRetry}>{t('kitDisplay.retry')}</Button>
      </div>
    );
  }
  const { variant, title, description, head, flat, actionLabel, actionIcon, onAction, ...rest } = props;
  return (
    <div {...rest} className={panel}>
      <div aria-hidden="true" className="relative mb-8 flex w-full max-w-[200px] justify-center">
        {!flat && <span className="absolute -bottom-3.5 h-7 w-full bg-[radial-gradient(closest-side,var(--kit-empty-glow),transparent)] motion-reduce:hidden [@media(prefers-reduced-transparency:reduce)]:hidden" />}
        <span className="relative size-[72px] max-w-full [&>*]:size-full">{head}</span>
      </div>
      <h3 className={titleClass}>{title}</h3>
      <p className={copy}>{description}</p>
      <Button variant="primary" className="mt-4" icon={actionIcon} onClick={onAction}>{actionLabel}</Button>
    </div>
  );
}
