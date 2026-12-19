// @ts-check
/**
 * The environment Kimi Code runs with, for a mission, the model probe and the plan usage alike.
 *
 * It is computed here rather than declared in the profile's `env` and `envFrom`: the daemon offers
 * accounts only to a profile that carries neither (`takesAccounts`, `backends/registry.ts`), since an
 * environment of its own could point the CLI at another sign-in than the account's. Each account is a
 * `KIMI_CODE_HOME` of its own, the folder Timon keeps for it (`ctx.provider.account.of`), so:
 *  - an account's launch runs on that folder, whatever the daemon's own `KIMI_CODE_HOME` says;
 *  - the base profile follows a `KIMI_CODE_HOME` its profile or the daemon names, else Kimi's default
 *    `~/.kimi-code`, as before accounts existed. It is a path, not a secret.
 */

/** @param {string | undefined} value */
function present(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

/**
 * @param {Pick<import('@timon-ai/sdk/provider').ProviderServices, 'account'>} services
 * @param {import('@timon-ai/sdk/provider').ProfileRuntime | undefined} profile
 * @param {Readonly<Record<string, string | undefined>>} [daemonEnv]
 * @returns {Record<string, string>}
 */
export function kimiCodeEnv(services, profile, daemonEnv = process.env) {
  const account = profile ? services.account.of(profile) : undefined;
  const home = account?.configDir ?? present(profile?.env?.KIMI_CODE_HOME) ?? present(daemonEnv.KIMI_CODE_HOME);
  return {
    // A self-update in the middle of a mission, or of the model probe, would replace the program under it.
    KIMI_CODE_NO_AUTO_UPDATE: '1',
    ...(home ? { KIMI_CODE_HOME: home } : {}),
  };
}
