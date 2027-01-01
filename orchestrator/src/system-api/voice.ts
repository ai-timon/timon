import { callControl } from '../plugins/voice-facade.js';
import type { SystemScope } from './index.js';

export function open({ ctx }: SystemScope) {
  const { begin, follow, answer, end, onPage, dispose } = callControl();
  ctx.effect(() => dispose);
  return { begin, follow, answer, end, onPage };
}
