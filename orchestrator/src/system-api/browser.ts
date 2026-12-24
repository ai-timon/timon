/** System area `browser`: the built-in browser, its profiles and the commands the desktop answers. */
import { getBrowserProfile, resolveBrowserProfile } from '../browser-profiles.js';
import { resolveBrowserProject } from '../browser-project.js';
import { browserErrorBody, callNativeBrowser, NativeBrowserError } from '../native-browser-provider.js';

export function open() {
  return { getBrowserProfile, resolveBrowserProfile, resolveBrowserProject, callNativeBrowser, browserErrorBody, NativeBrowserError };
}
