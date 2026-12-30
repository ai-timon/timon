/** Which plugins of a tree are still running their disposers. */
import { FiberState, type Context } from '@deepseek-ai/cordis';

/** `FiberState` is a `const enum`: it only exists at compile time (see `activation-audit.ts`). */
const FIBER_UNLOADING = 5 as FiberState.UNLOADING;

/**
 * Call BEFORE disposing the tree: cordis takes a plugin out of its registry
 * before running its disposers. Returns the names still unloading when asked.
 */
export function watchUnloading(ctx: Context): () => string[] {
  const fibers = [...ctx.registry.values()].flatMap((runtime) => [...runtime.fibers]);
  return () => fibers.filter((fiber) => fiber.state === FIBER_UNLOADING).map((fiber) => fiber.name);
}
