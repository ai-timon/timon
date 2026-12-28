import type { ComponentProps } from 'react';
import { X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';

/** The cross every overlay shares: 28 with a small picto, a full target on a phone. */
export function CloseButton({ className, ...props }: Omit<ComponentProps<'button'>, 'aria-label' | 'children'>) {
  return <IconButton {...props} size="sm" icon={<X />} aria-label={t('kitOverlays.close')}
    className={cn('max-sm:size-kit-touch-target max-sm:[&_svg]:size-kit-icon-size', className)} />;
}
