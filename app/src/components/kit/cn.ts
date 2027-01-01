import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import { KIT_RADII, KIT_SHADOWS, KIT_SIZES, KIT_TEXT } from './scale';

/**
 * The library's `cn`. The app's own (`@/lib/utils`) does not know the `kit-`
 * names: it takes `text-kit-ui` for a colour, so that `text-kit-ui
 * text-kit-foreground` would lose its size without a word.
 */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: KIT_SIZES.map((name) => `kit-${name}`),
      borderRadius: KIT_RADII.map((name) => name.replace('radius-', 'kit-')),
    },
    classGroups: {
      'font-size': [{ text: Object.keys(KIT_TEXT).map((name) => `kit-${name}`) }],
      shadow: [{ shadow: KIT_SHADOWS.map((name) => name.replace('shadow-', 'kit-')) }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
