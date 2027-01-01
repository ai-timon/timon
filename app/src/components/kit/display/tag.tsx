'use client';

import { useRef, type ComponentProps, type ReactElement } from 'react';
import { X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';

const colours = {
  teal: 'bg-kit-tag-teal text-kit-tag-teal-ink',
  azure: 'bg-kit-tag-azure text-kit-tag-azure-ink',
  violet: 'bg-kit-tag-violet text-kit-tag-violet-ink',
  orchid: 'bg-kit-tag-orchid text-kit-tag-orchid-ink',
  rose: 'bg-kit-tag-rose text-kit-tag-rose-ink',
  sand: 'bg-kit-tag-sand text-kit-tag-sand-ink',
};

export type TagProps = Omit<ComponentProps<'span'>, 'children' | 'onClick'> & {
  family: keyof typeof colours;
  label: string;
} & (
  | { variant?: 'static' }
  | { variant: 'clickable'; pressed: boolean; onPressedChange: (pressed: boolean) => void }
  | { variant: 'removable'; onRemove: () => void }
);

const target = cn('inline-flex items-center justify-center rounded-kit-chip [--kit-fill:transparent] kit-coarse:min-h-kit-touch-target', KIT_FILL, KIT_PRESS, KIT_FOCUS);

export function Tag({ family, label, className, ...props }: TagProps): ReactElement {
  const leaving = useRef(false);
  const look = cn('inline-flex h-kit-pill-height items-center rounded-kit-chip text-kit-small font-semibold', colours[family]);
  if (props.variant === 'clickable') {
    const { variant, pressed, onPressedChange, ...rest } = props;
    return (
      <span {...rest} className={cn(look, className)}>
        <button type="button" className={cn(target, 'h-full px-3 aria-pressed:underline aria-pressed:underline-offset-4')} aria-pressed={pressed} onClick={() => onPressedChange(!pressed)}>
          {label}
        </button>
      </span>
    );
  }
  if (props.variant === 'removable') {
    const { variant, onRemove, ...rest } = props;
    const remove = (button: HTMLButtonElement): void => {
      if (leaving.current) return;
      const tag = button.parentElement!;
      const duration = parseFloat(getComputedStyle(tag).getPropertyValue('--kit-duration-fast'));
      if (!duration || !tag.animate || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
        onRemove();
        return;
      }
      leaving.current = true;
      const animation = tag.animate([{ transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(0)', opacity: 0 }], duration);
      // A cancelled animation must not cancel the user's action.
      animation.onfinish = animation.oncancel = () => {
        leaving.current = false;
        onRemove();
      };
    };
    return (
      <span {...rest} className={cn(look, 'ps-3', className)}>
        {label}
        <button type="button" className={cn(target, 'size-6 kit-coarse:min-w-kit-touch-target')} aria-label={t('kitDisplay.remove', { label })}
          onClick={event => remove(event.currentTarget)} onKeyDown={event => { if (event.key === 'Backspace') { event.preventDefault(); remove(event.currentTarget); } }}>
          <X aria-hidden="true" strokeWidth={1.75} className="size-kit-icon-size-sm opacity-80" />
        </button>
      </span>
    );
  }
  const { variant, ...rest } = props;
  return <span {...rest} className={cn(look, 'px-3', className)}>{label}</span>;
}
