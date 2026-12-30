import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';
import { KIT_COLORS, KIT_RADII, KIT_SHADOWS, KIT_SIZES, KIT_TEXT } from './scale';

/**
 * The library's utilities, added next to the app's in `tailwind.config.ts`.
 * A utility is the token's name without its dashes: `--kit-surface-1` is
 * `bg-kit-surface-1`, `--kit-control-height` is `h-kit-control-height`. Every
 * name carries `kit-`, so no class an existing screen uses changes meaning.
 */

/** A token that keeps Tailwind's opacity modifier (`bg-kit-primary/20`), which a bare `var()` would ignore. */
const colour = (name: string): string => `color-mix(in srgb, var(--kit-${name}) calc(<alpha-value> * 100%), transparent)`;

const byName = (names: readonly string[], value: (name: string) => string, strip = ''): Record<string, string> =>
  Object.fromEntries(names.map((name) => [`kit-${name.slice(strip.length)}`, value(name)]));

const token = (name: string): string => `var(--kit-${name})`;

/** Nothing reacts to the pointer on a control that is disabled or busy. `:where` keeps it as weak as a plain `hover:`. */
const LIVE = ':where(:not(:disabled, [data-disabled], [aria-disabled="true"], [aria-busy="true"]))';

export const kitPreset = {
  content: [],
  theme: {
    extend: {
      colors: byName(KIT_COLORS, colour),
      spacing: byName(KIT_SIZES, token),
      borderRadius: byName(KIT_RADII, token, 'radius-'),
      boxShadow: byName(KIT_SHADOWS, token, 'shadow-'),
      fontSize: Object.fromEntries(Object.entries(KIT_TEXT).map(([name, [size, lineHeight, fontWeight, letterSpacing]]) => (
        [`kit-${name}`, [size, { lineHeight, fontWeight, letterSpacing }]]
      ))),
      transitionDuration: byName(['duration-fast', 'duration-base', 'duration-slow', 'duration-scene'], token, 'duration-'),
      transitionTimingFunction: { 'kit-out': token('ease-out') },
      opacity: { 'kit-disabled': token('disabled-opacity') },
      backgroundImage: byName(['indicator-fill', 'backdrop-calm', 'scene-base', 'scene-glows'], token),
    },
  },
  plugins: [
    plugin(({ addVariant }) => {
      // Behind `hover: hover`, or a tap would leave the control lit on a phone.
      addVariant('kit-hover', `@media (hover: hover) { &:hover${LIVE} }`);
      addVariant('kit-press', `&:active${LIVE}`);
      addVariant('kit-coarse', '@media (pointer: coarse)');
    }),
  ],
} satisfies Config;
