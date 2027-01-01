/**
 * What an agent may do with the computer it drives, one level for the whole machine:
 *
 * - `off` (the default): nothing;
 * - `read`: it looks (captures, windows, the text of a window) and touches nothing;
 * - `write`: it also uses the mouse, the keyboard and the windows, with no question on the way.
 *
 * Only a signed-in person changes it (`computerLevelDenied`, users/privileged-overrides.ts). Whatever the
 * level, the written action rules win, `COMPUTER_SECRET_APPS` stays closed, and Timon's own windows keep a
 * setting of their own (`timon-access.ts`).
 *
 * A leaf module: it imports nothing.
 */
export const COMPUTER_USE_LEVELS = ['off', 'read', 'write'] as const;
export type ComputerUseLevel = (typeof COMPUTER_USE_LEVELS)[number];

export function isComputerUseLevel(value: unknown): value is ComputerUseLevel {
  return value === 'off' || value === 'read' || value === 'write';
}

/** Why a `computer_use` value is not acceptable, or null. */
export function computerUseLevelRefusal(value: unknown): string | null {
  return isComputerUseLevel(value) ? null : "computer_use must be 'off', 'read' or 'write'";
}

/** The fields of the permissions per application, replaced by the level: read once to migrate, never written again. */
export const RETIRED_COMPUTER_USE_KEYS = [
  'computer_use_apps', 'computer_use_mode', 'computer_use_all_apps', 'computer_use_excluded_apps',
] as const;

/**
 * The level as stored, read defensively: anything unknown is `off`.
 *
 * A config written before the levels holds `true` and a list of applications. It reads as `read`, never as
 * `write`: the person allowed some applications, not the whole computer, and raises the level themselves.
 * `true` with nothing allowed could do nothing, so it reads as `off`.
 */
export function storedComputerUse(cfg: object): ComputerUseLevel {
  const { computer_use: level, computer_use_apps: apps, computer_use_all_apps: all } = cfg as Record<string, unknown>;
  if (isComputerUseLevel(level)) return level;
  if (level !== true) return 'off';
  return all === true || (Array.isArray(apps) && apps.length > 0) ? 'read' : 'off';
}

/** Writes the level in its current shape and drops the retired fields: every save of a config goes through it. */
export function settleComputerUse(cfg: object): void {
  const fields = cfg as Record<string, unknown>;
  if ('computer_use' in fields) fields.computer_use = storedComputerUse(cfg);
  for (const key of RETIRED_COMPUTER_USE_KEYS) delete fields[key];
}

/** The commands that only look. Closed on purpose: a command added later is refused at `read` until it is listed here. */
const READING = new Set(['status', 'screenshot', 'cursor_position', 'list_windows', 'wait', 'wait_for', 'a11y_tree']);

export function isReadingCommand(command: string): boolean {
  return READING.has(command);
}

/**
 * The password managers and key stores of the three systems: closed to every agent at every level, on the
 * screen and through accessibility. Each is named by every spelling the desktop may read for it: the macOS
 * bundle id, the displayed name, the executable name or the X11 window class.
 */
export const COMPUTER_SECRET_APPS: readonly string[] = Object.freeze([
  'KeePassXC', 'org.keepassxc.keepassxc', 'KeePass', 'KeeWeb',
  '1Password', 'com.1password.1password', 'com.agilebits.onepassword7',
  'Bitwarden', 'com.bitwarden.desktop',
  'Dashlane', 'LastPass', 'Enpass', 'Proton Pass', 'ProtonPass', 'NordPass', 'RoboForm', 'Keeper Password Manager',
  'Keychain Access', 'com.apple.keychainaccess', 'Passwords', 'com.apple.Passwords',
  'Seahorse', 'org.gnome.seahorse.Application', 'kwalletmanager5', 'KWalletManager',
]);
