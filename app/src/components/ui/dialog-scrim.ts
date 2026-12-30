/**
 * The scrim under a dialog. Out of `dialog.tsx`, whose exports are all part of
 * the plugin UI kit: only a dialog that paints its own scrim needs it.
 *
 * A warm, lighter scrim in light: black at 80% turned the beige page a
 * dirty grey. Dark keeps a deep one, a little lighter than before.
 */
export const DIALOG_SCRIM =
  'timon-window-layer fixed inset-0 z-50 bg-[hsl(30_20%_12%/0.38)] dark:bg-black/70 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0';
