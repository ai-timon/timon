/**
 * The routines are listed by the Triggers page, which the `triggers` package
 * registers. This half only stands in while that package is off or removed (a
 * Free licence minted before it existed runs routines without it), so the
 * routines keep a page. The page is loaded then only.
 */
import { whileModuleOff, type ClientContext } from '@timon/system';

export function apply(ctx: ClientContext): void {
  whileModuleOff(ctx, '@timon/triggers', (held) => {
    held.effect(() => {
      const leaves: Array<() => void> = [];
      let gone = false;
      void import('./stand-in.js').then(({ standIn }) => {
        if (gone) return;
        standIn({ ...held, effect: (setup) => { const leave = setup(); if (leave) leaves.push(leave); } });
      });
      return () => {
        gone = true;
        for (const leave of leaves.splice(0).reverse()) leave();
      };
    });
  });
}
