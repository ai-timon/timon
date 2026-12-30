/**
 * The names of the library's tokens, as data: `tailwind-preset.ts` makes
 * utilities of them and `cn.ts` tells them apart when it merges classes. The
 * values are in `styles/kit.css`, except the type scale, which lives here.
 */

/** `bg-kit-…`, `text-kit-…`, `fill-kit-…`. */
export const KIT_COLORS = [
  'chrome', 'surface-sunken', 'surface-0', 'surface-1', 'surface-2', 'surface-3', 'surface-4', 'surface-chip',
  'table-stripe', 'segment-active', 'step-1', 'step-2', 'step-3', 'control', 'control-off', 'scrim',
  'foreground', 'foreground-2', 'muted-foreground', 'faint-foreground',
  'primary', 'primary-foreground', 'primary-text', 'primary-glow', 'glow-warm', 'ring',
  'success', 'warning', 'destructive',
  'state-working', 'state-done', 'state-waiting', 'state-blocked', 'state-idle',
  'tag-teal', 'tag-teal-ink', 'tag-azure', 'tag-azure-ink', 'tag-violet', 'tag-violet-ink',
  'tag-orchid', 'tag-orchid-ink', 'tag-rose', 'tag-rose-ink', 'tag-sand', 'tag-sand-ink',
  'syntax-keyword', 'syntax-function', 'syntax-string', 'syntax-number',
] as const;

/** `h-kit-…`, `w-kit-…`, `size-kit-…`, `p-kit-…`, `gap-kit-…`. */
export const KIT_SIZES = [
  'topbar-height', 'nav-width', 'island-gap', 'island-padding', 'card-padding',
  'control-height', 'row-height', 'list-row-height', 'settings-row-height', 'phone-header-height', 'phone-action-height',
  'button-height-sm', 'button-height-lg', 'touch-target', 'icon-size', 'icon-size-sm',
  'pill-height', 'pill-row-height', 'count-size', 'badge-size', 'badge-inset', 'dot-size',
  'switch-width', 'switch-height', 'switch-thumb', 'check-size', 'slider-track', 'slider-thumb', 'progress-height',
  'dialog-width', 'dialog-width-lg', 'toast-width', 'drawer-width', 'palette-width', 'sheet-handle-width', 'sheet-handle-height',
  'logo-mark-height', 'message-max-width', 'composer-min-height', 'mascot-perch', 'context-ring-size', 'agent-tab-height',
  'askbox-width', 'wheel-radius', 'fab-size', 'fab-inset',
  'quota-ring-size', 'quota-ring-stroke', 'quota-ring-gap', 'quota-ring-overlap',
  'scene-height-home', 'scene-height-cockpit', 'scene-height-create',
] as const;

/** `rounded-kit-card` for `--kit-radius-card`. */
export const KIT_RADII = [
  'radius-inline', 'radius-item', 'radius-card', 'radius-menu', 'radius-island',
  'radius-sheet', 'radius-dialog', 'radius-workspace', 'radius-control', 'radius-chip',
] as const;

/** `shadow-kit-2` for `--kit-shadow-2`. */
export const KIT_SHADOWS = ['shadow-1', 'shadow-2', 'shadow-3'] as const;

/**
 * `text-kit-ui`: size, line height, weight and tracking in one class. Written
 * in pixels here rather than as tokens, so that the checks that measure text
 * (`touch-input-font-size.test.ts`) can read the size from the class.
 */
export const KIT_TEXT = {
  display: ['36px', '42px', '700', '-0.022em'],
  h1: ['26px', '32px', '700', '-0.018em'],
  'h1-phone': ['22px', '28px', '700', '-0.016em'],
  h2: ['18px', '24px', '650', '-0.010em'],
  title: ['15px', '22px', '600', '-0.004em'],
  body: ['14px', '21px', '400', '0em'],
  ui: ['13px', '18px', '500', '0em'],
  small: ['12px', '17px', '450', '0em'],
  micro: ['11px', '15px', '500', '0.01em'],
  figure: ['30px', '34px', '700', '-0.020em'],
} as const satisfies Record<string, readonly [string, string, string, string]>;
