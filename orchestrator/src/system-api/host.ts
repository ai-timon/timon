/** System area `host`: the adapter of this machine's system. A package never calls a program of its own. */
import { getHost, type Host } from '../host/index.js';
import { processImage } from '../host/process-tree.js';
import type { SystemScope } from './index.js';

export function open({ root }: SystemScope) {
  return {
    /** The one the kernel runs on. */
    getHost: (): Host => (root.get('host') as Host | undefined) ?? getHost(),
    processImage,
  };
}
