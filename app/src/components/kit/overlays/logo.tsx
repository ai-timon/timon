import type { ComponentProps } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';

export interface LogoProps extends ComponentProps<'a'> {
  href: string;
  expert?: boolean;
  /** `scene` and `monochrome` are colours: over the horizon, and in print. */
  variant?: 'mark' | 'full' | 'scene' | 'monochrome';
  /** The whole word without waiting for the pointer. On by itself with `full`. */
  word?: boolean;
  /** Height of the T in pixels, 20 in the bar. Never under 14, nor under 16 with the word. */
  size?: number;
}

const REVEAL_MS = 280;
const EXIT_MS = 160;

export function Logo({ href, expert, variant = 'mark', word: full = variant === 'full', size, className, style, ...props }: LogoProps) {
  return (
    <a href={href} aria-label={expert ? t('kitOverlays.cockpit') : t('kitOverlays.home')} {...props}
      style={{ '--reveal': REVEAL_MS + 'ms', '--exit': EXIT_MS + 'ms', ...(size && { '--kit-logo-mark-height': size + 'px' }), ...style } as React.CSSProperties}
      // Around the drawing, its clear space: 0.6 of its height.
      className={cn('group relative inline-flex h-[calc(2.2*var(--kit-logo-mark-height))] min-h-kit-touch-target shrink-0 items-center px-[calc(.6*var(--kit-logo-mark-height))] no-underline',
        full ? 'w-[calc(6.916*var(--kit-logo-mark-height))]' : 'w-[calc(2.764*var(--kit-logo-mark-height))]',
        variant === 'monochrome' ? 'text-kit-foreground' : variant === 'scene' ? 'text-kit-foreground [[data-kit-theme=light]_&]:text-kit-primary [.light_&]:text-kit-primary' : 'text-kit-primary',
        KIT_FOCUS, className)}>
      <svg aria-hidden="true" viewBox="0 0 783.1 137" className="pointer-events-none absolute z-10 h-kit-logo-mark-height w-auto max-w-none fill-current">
        <g transform="translate(-38.4 -73.2)">
          <path d="M249.98,73.27H71.37c-5,0-9.57,2.86-11.75,7.36l-20.47,42.21c-2.1,4.33,1.04,9.36,5.85,9.38l28.81.08c4.84.01,9.57-1.45,13.55-4.21,9.54-6.59,15.26-23.67,42.17-23.67l80.52-.21c16.23,0,27.25-7.57,33.79-15.23-7.83,10.57-12.99,21.79-45.24,21.79l-68.49.45c-15.19.09-28.98,15.48-35.25,28.84l-29.9,61.5c-.06.13-.12.27-.16.41-1.11,4.12,2,8.22,6.31,8.22l41.45-.07c4.73,0,9.08-2.57,11.38-6.7l23.98-49.26c6.4-11.69,14.84-21.84,30.98-21.84l38.55-.05c5,0,9.56-2.87,11.74-7.38l23.05-47.71c.99-1.71-.23-3.91-2.26-3.91Z"/>
          <g className={full ? undefined : 'opacity-0 transition-[opacity,clip-path] [transition-duration:var(--exit)] ease-kit-out motion-safe:[clip-path:inset(0_100%_0_0)] group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:group-hover:[clip-path:inset(0)] motion-safe:group-focus-visible:[clip-path:inset(0)] motion-safe:group-hover:[transition-duration:var(--reveal)] motion-safe:group-focus-visible:[transition-duration:var(--reveal)] motion-reduce:[transition-duration:var(--kit-duration-fast)]'}>
            <path d="M667.26,110.07c-17.52-11.3-46.02-9.97-65.78-4.19-23.02,6.74-41.94,23.22-48.32,46.650-1.98,7.3-1.82,14.79,1.19,21.72,6.95,16.02,27.010,20.62,43.91,21.12,15.21.45,29.67-2.06,43.23-7.93,19.56-8.47,34.07-24.79,38.52-45.76,2.78-13.12-1.46-24.33-12.75-31.61ZM641.8,156.92c-8.97,10.39-21.2,15.86-34.73,16.04-5.5.07-10.68-.27-15.75-2.2-5.92-2.25-9.29-7.7-8.59-14.11.61-5.57,2.7-10.66,5.93-15.34,6.56-9.52,16.58-15.82,27.98-18.04,9.21-1.79,24.01-1.93,30.62,4.12,7.75,7.09,1.44,21.55-5.45,29.53Z"/>
            <polygon points="790.31 103.54 765.42 158.16 760.81 149.22 737.46 103.54 709.72 103.54 669.68 193.43 700.42 193.43 724.64 139.54 752.22 193.43 779.89 193.43 821.5 103.54 790.31 103.54"/>
            <polygon points="389.81 103.54 346.61 193.43 377.85 193.43 420.23 103.54 389.81 103.54"/>
            <path d="M366.38,123.81l10.75-20.26h-102.64l-11.26,20.26h39.16l-33.93,68.5c.29.52.8.95,1.32,1.15l27.62-.03c2.05-.02,2.75-1.15,3.65-3.1l30.78-66.52h34.56Z"/>
            <polygon points="528.88 103.54 478.63 145.19 467.67 103.54 437.31 103.54 395.1 193.43 425.4 193.43 448.82 139.46 459.35 175.85 474.16 175.85 517.61 139.14 492.85 193.43 523.63 193.43 564.2 103.54 528.88 103.54"/>
          </g>
        </g>
      </svg>
    </a>
  );
}
