/** System area `backends`: whose subscription a person's own sessions run on. */
import { BackendAccountError, resolveLaunchBackend } from '../backends/account-launch.js';
import { accountConfigDir } from '../backends/accounts.js';
import { getHostSignIn, hostSignInDir } from '../backends/host-sign-in.js';

export function open() {
  return {
    BackendAccountError,
    /**
     * The folder of the sign-in this person's missions use on a backend: their
     * account, else the host sign-in Timon keeps. `null`: the CLI's own place.
     * Throws the account's refusal, never falls back on another subscription.
     */
    signInFolder(backend: string, userId: string | null): string | null {
      const { account } = resolveLaunchBackend(backend, userId);
      if (account) return accountConfigDir(account.id);
      return getHostSignIn(backend) ? hostSignInDir(backend) : null;
    },
  };
}
