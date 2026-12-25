/** System area `backends`: whose subscription a person's own sessions run on, and which models a short question may go to. */
import { isBackendCoolingDown } from '../backend-fallback.js';
import { BackendAccountError, missionLaunchBackend, resolveLaunchBackend } from '../backends/account-launch.js';
import { accountConfigDir } from '../backends/accounts.js';
import { backendBinaryAvailable } from '../backends/binary-check.js';
import { backendCatalog, catalogBackend } from '../backends/catalog.js';
import { getHostSignIn, hostSignInDir } from '../backends/host-sign-in.js';
import { backendRunsMinimalPrompt } from '../backends/registry.js';
import { providerSignedOut } from '../backends/sign-in-state.js';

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
    /** The providers and their models, the one a mission runs on, and the account a launch would really use. */
    backendCatalog, catalogBackend, missionLaunchBackend, resolveLaunchBackend,
    /** Whether a provider can answer a one-off question with no tool, and whether it can answer now. */
    backendRunsMinimalPrompt,
    canAnswerNow: (backend: string): boolean => !isBackendCoolingDown(backend) && backendBinaryAvailable(backend) && !providerSignedOut(backend),
  };
}
