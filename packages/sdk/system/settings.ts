/** System area `settings`: the operator's settings, resolved as everywhere (environment, config file, settings table, default). */

/** What `timon.settings` holds. */
export interface SystemSettings {
  settingBool: (key: string) => boolean;
  settingInt: (key: string) => number;
  settingNum: (key: string) => number;
  settingStr: (key: string) => string;
}
