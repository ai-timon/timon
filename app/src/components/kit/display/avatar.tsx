'use client';

import { useState, type ComponentProps, type ReactElement } from 'react';
import { cn } from '../cn';

export interface AvatarProps extends Omit<ComponentProps<'span'>, 'children'> {
  name: string;
  src?: string;
  size?: 'md' | 'dense';
  /** Set when the person's name is already written beside the avatar. */
  decorative?: boolean;
  variant?: 'initials' | 'image';
}

/** For an account menu, place inside the menu trigger and name that button. */
export function Avatar({ name, src, size = 'md', decorative, variant = src ? 'image' : 'initials', className, ...props }: AvatarProps): ReactElement {
  const [failed, setFailed] = useState<string>();
  const image = variant === 'image' && src && src !== failed;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
  return (
    <span {...props} aria-hidden={decorative || undefined} className={cn(
      'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-kit-surface-4 text-kit-micro font-[650] text-kit-foreground',
      size === 'dense' ? 'size-6' : 'size-8', className,
    )}>
      {image ? (
        // The picture can require the browser's session cookie.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={decorative ? '' : name} onError={() => setFailed(src)} className="size-full object-cover" />
      ) : <span role="img" aria-label={name}>{initials}</span>}
    </span>
  );
}
