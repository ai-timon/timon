/**
 * Where a `timon://app/<id>[?window=1]` link reaches the shell: the system's
 * `open-url` (macOS), the command line of a first launch, and the one a second
 * launch hands over (`second-instance`; Windows and Linux launchers start
 * Timon's executable with the link as its last argument). All three end in
 * `parseStandaloneAppLink`: there is no second reader.
 */
import { parseStandaloneAppLink } from './app-install-format.js';

export const STANDALONE_SCHEME = 'timon';

export type StandaloneLink = { id: string; window: boolean };

/**
 * The app link among the arguments of a launch, or `null`. Every argument that
 * names the scheme counts, whatever its case: one that is not a valid link, or
 * two of them, open nothing (a launch is never guessed). Switches Chromium or
 * the system add around it are ignored.
 */
export function standaloneLinkFromArgv(argv: readonly unknown[]): StandaloneLink | null {
  const candidates = argv.filter((arg): arg is string => typeof arg === 'string' && arg.slice(0, STANDALONE_SCHEME.length + 1).toLowerCase() === `${STANDALONE_SCHEME}:`);
  if (candidates.length !== 1) return null;
  return parseStandaloneAppLink(candidates[0]);
}
