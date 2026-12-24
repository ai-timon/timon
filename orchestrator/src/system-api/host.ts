/** System area `host`: the adapter of this machine's system. A package never calls a program of its own. */
import { getHost } from '../host/index.js';
import { processImage } from '../host/process-tree.js';

export function open() {
  return { getHost, processImage };
}
