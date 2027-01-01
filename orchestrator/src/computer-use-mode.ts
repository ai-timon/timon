/**
 * How an application of a shared computer is driven, as the person of that computer set it in its policy
 * (`machines/store.ts`). An agent holds no such list: its level covers the whole computer (`computer-use/level.ts`).
 * A leaf module: it imports nothing.
 *
 * - `foreground`: the screen, the real pointer and keyboard;
 * - `virtual` ("Foreground, free pointer", macOS): the application's own window, events posted to its
 *   process, the person keeps their pointer and keyboard;
 * - `background`: accessibility only.
 */
export type ComputerUseMode = 'foreground' | 'virtual' | 'background';

/** An allowed application with the mode it is driven in. */
export type ComputerUseApp = { app: string; mode: ComputerUseMode };

/** How much a mode lets an agent take from the person: background < virtual < foreground. */
function rank(mode: ComputerUseMode): number {
  return mode === 'background' ? 0 : mode === 'virtual' ? 1 : 2;
}

/** The stricter of two modes: what two lists naming the same application both allow. */
export function stricterComputerUseMode(a: ComputerUseMode, b: ComputerUseMode): ComputerUseMode {
  return rank(a) <= rank(b) ? a : b;
}

/** The looser of the modes of a list, or `foreground` for an empty one: the default a list implies. */
export function loosestComputerUseMode(modes: readonly ComputerUseMode[]): ComputerUseMode {
  if (modes.length === 0) return 'foreground';
  return modes.reduce((best, mode) => (rank(mode) > rank(best) ? mode : best));
}
