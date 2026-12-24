/** System area `settings`: the operator's settings, resolved as everywhere (environment, config file, settings table, default). */
import { settingBool, settingInt, settingStr } from '../settings.js';

export function open() {
  return { settingBool, settingInt, settingStr };
}
