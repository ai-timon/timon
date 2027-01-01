/**
 * The states every interactive component of the library shares: same hover,
 * same press, same focus, same disabled look. Take these rather than writing
 * them again; a sheet that asks for something else says so.
 */

/** The one outline of the library: the keyboard's focus ring. Never remove it. */
export const KIT_FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kit-ring';

/** The same ring drawn inside, for an item whose container clips what overflows (a menu entry, a row). */
export const KIT_FOCUS_INSET =
  'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kit-ring';

/**
 * A fill that answers the pointer: the text colour laid over it, a little on
 * hover, more when pressed. The component says its fill in `--kit-fill`
 * (`[--kit-fill:var(--kit-primary)]`, or `transparent`), never with a `bg-*`,
 * and always says it: the variable is inherited, a parent's would show.
 */
export const KIT_FILL = [
  'bg-[color:var(--kit-fill)]',
  'kit-hover:bg-[color:color-mix(in_srgb,var(--kit-fill),var(--kit-foreground)_var(--kit-state-hover))]',
  'kit-press:bg-[color:color-mix(in_srgb,var(--kit-fill),var(--kit-foreground)_var(--kit-state-press))]',
  'motion-safe:transition-[background-color,transform] motion-safe:duration-kit-fast motion-safe:ease-kit-out',
].join(' ');

/**
 * The same answer for a field, barely: it is a large area sunk into its box, and
 * the wash of a button lifts it to the colour of that box. Pressing adds nothing,
 * or a click into a text area would flash it.
 */
export const KIT_FIELD_FILL = [
  'bg-[color:var(--kit-fill)]',
  'kit-hover:bg-[color:color-mix(in_srgb,var(--kit-fill),var(--kit-foreground)_var(--kit-field-hover))]',
  'kit-press:bg-[color:color-mix(in_srgb,var(--kit-fill),var(--kit-foreground)_var(--kit-field-hover))]',
  'motion-safe:transition-[background-color,transform] motion-safe:duration-kit-fast motion-safe:ease-kit-out',
].join(' ');

/** The slight shrink of a pressed button. */
export const KIT_PRESS = 'motion-safe:kit-press:scale-[.98]';

/** Say why next to a disabled control, and tie the reason to it with `aria-describedby`. */
export const KIT_DISABLED =
  'disabled:cursor-not-allowed disabled:opacity-kit-disabled aria-disabled:cursor-not-allowed aria-disabled:opacity-kit-disabled';
